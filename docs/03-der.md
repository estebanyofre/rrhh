# DER: modelo de datos

Modelo de datos en PostgreSQL (Supabase). Las reglas de negocio que respalda están en [`02-diseno-entidades.md`](02-diseno-entidades.md).

## 1. Convenciones

| Tema | Convención |
|---|---|
| Nombres | Tablas en plural, `snake_case`, solo minúsculas. Columnas en `snake_case` |
| Clave primaria | `id bigint generated always as identity`. La excepción es `usuarios.id`, que es `uuid` porque coincide con `auth.users.id` |
| Foráneas | `<entidad_en_singular>_id`. Siempre indexadas |
| Texto | `text`, sin longitud |
| Dinero | `numeric(12,2)` |
| Tasas | `numeric(6,3)` (porcentaje) y `numeric(5,2)` (porcentaje de forma de pago) |
| Fechas | `date` para fechas calendario, en ISO `YYYY-MM-DD`; `timestamptz` para momentos |
| Booleanos | `boolean`, nunca texto |
| Enumeraciones | Tipos `enum` de PostgreSQL para los estados |
| Borrado | Los datos con historia no se borran. Se desactivan o se cierran con fecha |
| Esquema | Tablas en `public`. Funciones de apoyo de RLS en `private`, que no está expuesto |
| Extensiones | `btree_gist`, para las restricciones de exclusión sobre rangos |

**Columnas comunes.** No se repiten en el diccionario.

| Columna | Tipo | Llevan |
|---|---|---|
| `creado_en` | `timestamptz not null default now()` | Todas |
| `actualizado_en` | `timestamptz not null default now()`, la actualiza un trigger | Todas salvo las de solo inserción: adjuntos, documentos, saldos, líneas, detalles y auditoría |
| `creado_por` | `uuid` referenciando `usuarios(id)` | Las de precios, vigencias, faltas, sanciones y solicitudes |

**Tipos enumerados:**

```sql
create type public.modalidad_categoria as enum ('MENSUAL', 'HORARIA');
create type public.estado_justificacion as enum ('SIN_JUSTIFICAR', 'PENDIENTE_REVISION', 'JUSTIFICADA', 'RECHAZADA');
create type public.estado_sancion as enum ('VIGENTE', 'ANULADA');
create type public.estado_solicitud as enum ('SOLICITADA', 'APROBADA', 'RECHAZADA', 'CANCELADA');
create type public.estado_planilla as enum ('BORRADOR', 'ENVIADA_A_FINANZAS', 'PAGADA');
create type public.estado_linea as enum ('OK', 'ADVERTENCIA', 'BLOQUEADA');
create type public.tipo_concepto as enum ('APORTE', 'CONTRIBUCION');
create type public.tipo_detalle as enum ('APORTE', 'CONTRIBUCION', 'BONIFICACION', 'DESCUENTO');
create type public.dia_especial_caso as enum ('FERIADO_TRABAJADO', 'FERIADO_NO_TRABAJADO', 'NO_LABORABLE_TRABAJADO', 'NO_LABORABLE_NO_TRABAJADO');
```

## 2. Diagrama general

```mermaid
erDiagram
    EMPRESAS ||--o{ UNIDADES_NEGOCIO : "tiene"
    EMPRESAS ||--o{ CATEGORIAS : "agrupa"
    UNIDADES_NEGOCIO ||--o{ EMPLEADO_UNIDAD_NEGOCIO : "recibe"
    EMPLEADOS ||--o{ EMPLEADO_UNIDAD_NEGOCIO : "pertenecio a"
    CATEGORIAS ||--o{ CATEGORIA_PRECIOS : "se remunera con"
    EMPLEADOS ||--o{ EMPLEADO_CATEGORIAS : "tuvo"
    CATEGORIAS ||--o{ EMPLEADO_CATEGORIAS : "fue asignada en"
    EMPLEADOS ||--o{ FALTAS : "registra"
    EMPLEADOS ||--o{ SANCIONES : "recibe"
    FALTAS |o--o{ SANCIONES : "origina"
    EMPLEADOS ||--o{ VACACIONES_SALDOS : "acumula"
    EMPLEADOS ||--o{ SOLICITUDES_VACACIONES : "pide"
    PERIODOS_LIQUIDACION ||--|| PLANILLAS : "se paga en"
    PLANILLAS ||--o{ LINEAS_PLANILLA : "contiene"
    EMPLEADOS ||--o{ LINEAS_PLANILLA : "cobra en"
    CATEGORIA_PRECIOS ||--o{ LINEAS_PLANILLA : "se congela en"
    LINEAS_PLANILLA ||--o{ LINEAS_CONCEPTOS : "se compone de"
    USUARIOS |o--o| EMPLEADOS : "se vincula a"
```

La línea punteada conceptual es esta: `categoria_precios.id` viaja hasta `lineas_planilla.categoria_precio_id`. Esa foránea es el vínculo entre el historial de importes y el historial de pagos.

## 3. Organización e identidad

```mermaid
erDiagram
    EMPRESAS {
        bigint id PK
        text nombre
        text cuit
        smallint base_dias_mes
        smallint umbral_grupo_kpi
        smallint umbral_sanciones_riesgo
    }
    UNIDADES_NEGOCIO {
        bigint id PK
        bigint empresa_id FK
        text codigo
        text nombre
        boolean activa
    }
    USUARIOS {
        uuid id PK
        text apellido
        text nombres
        text email UK
        bigint perfil_id FK
        boolean activo
        timestamptz ultimo_acceso_en
    }
    PERFILES {
        bigint id PK
        text codigo UK
        text nombre
        boolean es_sistema
        boolean activo
    }
    PERMISOS {
        bigint id PK
        text codigo UK
        text modulo
        text nombre
    }
    PERFIL_PERMISOS {
        bigint perfil_id PK,FK
        bigint permiso_id PK,FK
    }
    USUARIO_UNIDAD_NEGOCIO {
        uuid usuario_id PK,FK
        bigint unidad_negocio_id PK,FK
    }
    EMPRESAS ||--o{ UNIDADES_NEGOCIO : "tiene"
    PERFILES ||--o{ USUARIOS : "asigna"
    PERFILES ||--o{ PERFIL_PERMISOS : "habilita"
    PERMISOS ||--o{ PERFIL_PERMISOS : "integra"
    USUARIOS ||--o{ USUARIO_UNIDAD_NEGOCIO : "limita"
```

### `empresas`

Muchas filas desde TK-39 (antes una sola, `RN-ORG-08` reemplazada). Guarda los parámetros de cada empresa y `activa`: suspenderla bloquea las sesiones de trabajo sin borrar datos. El alta es solo del super admin por `private.registrar_empresa_de_plataforma(...)`; un trigger carga las formas de pago, los recargos y la escala de antigüedad iniciales.

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `nombre` | `text` | No | | |
| `razon_social` | `text` | Sí | | |
| `cuit` | `text` | Sí | | 11 dígitos |
| `nombre_fantasia` | `text` | Sí | | El nombre comercial, si difiere de la razón social |
| `logo_path` | `text` | Sí | | Ruta del logo en el bucket privado `empresa-logo` |
| `base_dias_mes` | `smallint` | No | `30` | Días que se toman como mes completo. Entre 28 y 31 |
| `umbral_grupo_kpi` | `smallint` | No | `3` | Mínimo de empleados para mostrar importes en indicadores |
| `umbral_sanciones_riesgo` | `smallint` | No | `3` | Sanciones vigentes a partir de las cuales un empleado está en riesgo |

La única fila se edita por `organizacion:administrar` (política `empresas_edicion`, grant por columna). El alta de la primera empresa va por `private.registrar_empresa(...)`, que verifica el permiso y rechaza si ya hay una (RN-ORG-08); un trigger carga las formas de pago y la escala de antigüedad iniciales. El logo vive en el bucket privado `empresa-logo` (png, jpeg o webp, hasta 2 MB) y la fila guarda solo su ruta.

### `unidades_negocio`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `empresa_id` | `bigint` | No | | FK a `empresas`, `on delete restrict` |
| `codigo` | `text` | No | | |
| `nombre` | `text` | No | | |
| `activa` | `boolean` | No | `true` | |

Restricciones: único (`empresa_id`, `codigo`).

La desactivación de una categoría conserva sus precios y su historial. `private.proteger_categoria_con_empleados()` rechaza la transición a inactiva si hay una asignación vigente a la fecha de negocio (RN-CAT-09).

### `perfiles`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `codigo` | `text` | No | | Único: `ADMIN`, `RRHH`, `FINANZAS`, `JEFE_UNIDAD`, `EMPLEADO` |
| `nombre` | `text` | No | | |
| `descripcion` | `text` | Sí | | |
| `es_sistema` | `boolean` | No | `false` | Los del sistema no se borran ni cambian de código |
| `activo` | `boolean` | No | `true` | |

### `permisos`

Catálogo. Se carga en el seed y coincide con `application/shared/Permiso.ts`.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `codigo` | `text` | No | Único. Formato `<modulo>:<accion>` |
| `modulo` | `text` | No | |
| `nombre` | `text` | No | |

### `perfil_permisos`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `perfil_id` | `bigint` | No | FK a `perfiles`, `on delete cascade` |
| `permiso_id` | `bigint` | No | FK a `permisos`, `on delete cascade` |

Clave primaria compuesta (`perfil_id`, `permiso_id`).

### `usuarios`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `uuid` | No | | PK. FK a `auth.users(id)`, `on delete cascade` |
| `apellido` | `text` | No | `''` | El trigger lo crea vacío; el caso de uso lo completa |
| `nombres` | `text` | No | `''` | |
| `email` | `text` | No | | Único global |
| `es_super_admin` | `boolean` | No | `false` | TK-39: cuenta de plataforma, sin membresías (trigger `private.proteger_super_admin_sin_membresias`) |
| `activo` | `boolean` | No | `true` | Global; cada membresía tiene el suyo |
| `ultimo_acceso_en` | `timestamptz` | Sí | | |

Sin `perfil_id` desde TK-39: el perfil vive en `empresa_usuarios`.

### `empresa_usuarios` (TK-39)

Membresía de un usuario en una empresa. PK compuesta (`empresa_id`, `usuario_id`).

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `empresa_id` | `bigint` | No | | FK a `empresas`, `on delete restrict` |
| `usuario_id` | `uuid` | No | | FK a `usuarios`, `on delete cascade` |
| `perfil_id` | `bigint` | No | | FK a `perfiles`, `on delete restrict` |
| `activo` | `boolean` | No | `true` | Acceso a esta empresa (UC-04) |
| `estado` | `estado_membresia` | No | `ACTIVA` | `PENDIENTE`/`ACTIVA`/`RECHAZADA` (invitación a existente, UC-58) |
| `ultimo_acceso_en` | `timestamptz` | Sí | | Se fija al elegir la empresa |
| `creado_en`, `actualizado_en` | `timestamptz` | No | | Columnas comunes |

### `usuario_unidad_negocio`

Alcance de una membresía. Sin filas significa toda la empresa activa, salvo para `JEFE_UNIDAD`, que exige al menos una de esa empresa.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `empresa_id` | `bigint` | No | TK-39: la empresa de la membresía; FK compuesta a `empresa_usuarios` |
| `usuario_id` | `uuid` | No | FK a `usuarios`, `on delete cascade` |
| `unidad_negocio_id` | `bigint` | No | FK a `unidades_negocio`, `on delete cascade`; debe ser de `empresa_id` (FK compuesta) |

PK compuesta (`empresa_id`, `usuario_id`, `unidad_negocio_id`).

### `codigos_respaldo` (TK-56, en `private`)

Los 10 códigos de respaldo de un usuario (RN-AUT-18). Sin acceso directo de `rrhh_app`: solo por las funciones de la sección 11. Nunca se guarda el código en claro.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `usuario_id` | `uuid` | No | FK a `usuarios`, `on delete cascade` |
| `hash` | `text` | No | SHA-256 del código normalizado |
| `creado_en` | `timestamptz` | No | |
| `usado_en` | `timestamptz` | Sí | Al usarse deja de servir (un solo uso) |

### `dispositivos_confiables` (TK-56, en `private`)

Este navegador o equipo recordado por 30 días (RN-AUT-19). En la base solo queda el hash del token de la cookie.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `usuario_id` | `uuid` | No | FK a `usuarios`, `on delete cascade` |
| `hash_token` | `text` | No | Único. SHA-256 del token de la cookie |
| `nombre` | `text` | No | Navegador y sistema operativo declarados al recordar |
| `creado_en` | `timestamptz` | No | |
| `expira_en` | `timestamptz` | No | `creado_en` + 30 días |
| `ultimo_uso` | `timestamptz` | Sí | Se fija al validar el dispositivo |
| `revocado_en` | `timestamptz` | Sí | Al revocarse vuelve a pedir el código |

### `sesiones_2fa` (TK-56, en `private`)

Sesiones ya verificadas por dispositivo recordado o por código de respaldo (RN-AUT-22). La verificación con la app deja la sesión en `aal2` y no necesita fila acá.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `session_id` | `uuid` | No | PK. El de los claims firmados de la sesión |
| `usuario_id` | `uuid` | No | FK a `usuarios`, `on delete cascade` |
| `motivo` | `text` | No | `dispositivo` o `respaldo` |
| `creado_en` | `timestamptz` | No | |

### Conexiones MCP (TK-85, ADR 0025)

Las tablas `private.conexiones_mcp`, `private.conexion_mcp_permisos` y `private.configuracion_mcp` tienen RLS activa y no ofrecen acceso directo a `rrhh_app` ni a la API. La conexión exige una membresía por `(empresa_id, usuario_id)`. OAuth identifica al cliente con `client_id`, único por usuario entre sus conexiones OAuth activas; una clave personal guarda solo su huella SHA-256. Una clave de escritura exige vencimiento.

`private.conexion_mcp_permisos` vincula la conexión con los permisos concedidos; una conexión sin filas no tiene permisos de operación. `private.configuracion_mcp` admite una única audiencia canónica y empieza vacía. El hook, aún desactivado, solo añade esa audiencia a emisiones con conexión OAuth vigente y membresía activa; emite las demás con su audiencia original. El servidor de recursos deberá rechazar audiencias ajenas y revalidar la conexión en cada llamada.

`private.evidencia_sesion_web_mcp` guarda la prueba de origen por conexión. La emisión exige una sesión web vigente del titular, con el doble factor verificado cuando corresponda; una sesión OAuth no sirve como origen. Luego se revalidan la conexión, la membresía y las anclas de doble factor sin exigir que la sesión web de origen siga abierta. Enrolar un factor invalida la evidencia emitida sin doble factor hasta una nueva autorización.

`private.resolver_conexion_mcp_clave` busca la huella exacta y `private.resolver_conexion_mcp_oauth` contrasta usuario, cliente y sesión OAuth con la conexión. Ambas devuelven solo conexiones elegibles con sus permisos concedidos. El servidor verifica primero el JWT para OAuth y después intersecta los permisos de la conexión con los actuales del actor de su empresa.

Las operaciones privadas de gestión listan las conexiones activas propias sin huellas, crean y rotan claves propias y revocan una conexión propia o, con perfil ADMIN, ajena de la empresa activa exacta. La emisión o rotación de una credencial exige evidencia de sesión web del titular. Volver a autorizar una conexión OAuth existente solo conserva o reduce sus permisos, escritura y vigencia.

La admisión de peticiones mantiene una única ventana activa de 60 segundos por conexión en `private.conexion_mcp_limite`. Solo una petición admitida actualiza el último uso. La auditoría de operaciones usa `auditoria_eventos`: conserva la conexión, el actor, la empresa, la operación, el resultado, una correlación y, cuando corresponde, un identificador del registro. No guarda credenciales, parámetros ni contenido de los documentos.

Las lecturas MCP proyectan importes, motivos de texto libre, diagnósticos y archivos fuera de las respuestas. Algunas listas del caso de uso actual se paginan en el transporte; paginarlas en SQL queda como deuda.

`private.conexion_mcp_operaciones` reclama la clave de idempotencia dentro de la transacción de la escritura y guarda solo su huella, la correlación y el resultado mínimo. Las funciones MCP de escritura exigen escritura vigente y permiso actual, ejecutan el negocio privado correspondiente y auditan antes de confirmar; un error revierte la reclamación junto con el negocio. Una repetición con el mismo payload devuelve el resultado guardado y una con otra huella es conflicto.

`private.conexion_mcp_confirmaciones` guarda las solicitudes de baja y sanciones preparadas por MCP, con huellas de payload y objetivo, resumen visible para aprobación, vencimiento de 30 minutos y estado. Solo RRHH/ADMIN de la empresa exacta pueden listarlas, confirmarlas o rechazarlas en la web. La ejecución consume la confirmación en la misma transacción que el negocio; si el objetivo cambió, no se ejecuta.

## 4. Personal y categorías

```mermaid
erDiagram
    FORMAS_PAGO {
        bigint id PK
        bigint empresa_id FK
        text codigo
        text nombre
        numeric porcentaje_rd
        numeric porcentaje_mt
        boolean activo
    }
    EMPLEADOS {
        bigint id PK
        text legajo UK
        text apellido
        text nombres
        text dni UK
        text cuit_cuil UK
        date fecha_ingreso
        date fecha_egreso
        bigint forma_pago_default_id FK
        uuid usuario_id UK
    }
    EMPLEADO_UNIDAD_NEGOCIO {
        bigint id PK
        bigint empleado_id FK
        bigint unidad_negocio_id FK
        date vigente_desde
        date vigente_hasta
        text motivo
    }
    EMPLEADO_CATEGORIAS {
        bigint id PK
        bigint empleado_id FK
        bigint categoria_id FK
        date vigente_desde
        date vigente_hasta
        text motivo
    }
    EMPLEADO_DOCUMENTOS {
        bigint id PK
        bigint empleado_id FK
        text titulo
        text storage_path UK
    }
    CATEGORIAS {
        bigint id PK
        bigint empresa_id FK
        text codigo
        text nombre
        modalidad_categoria modalidad
        boolean activa
    }
    CATEGORIA_PRECIOS {
        bigint id PK
        bigint categoria_id FK
        numeric importe
        date vigente_desde
        date vigente_hasta
        text motivo
    }
    FORMAS_PAGO ||--o{ EMPLEADOS : "default de"
    EMPLEADOS ||--o{ EMPLEADO_UNIDAD_NEGOCIO : "tiene"
    EMPLEADOS ||--o{ EMPLEADO_CATEGORIAS : "tiene"
    EMPLEADOS ||--o{ EMPLEADO_DOCUMENTOS : "adjunta"
    CATEGORIAS ||--o{ EMPLEADO_CATEGORIAS : "asignada en"
    CATEGORIAS ||--o{ CATEGORIA_PRECIOS : "valio"
```

### `empleados`

El legajo. Nunca se borra.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `legajo` | `text` | No | Único. No cambia |
| `apellido` | `text` | No | |
| `nombres` | `text` | No | |
| `dni` | `text` | No | Único. 8 dígitos |
| `cuit_cuil` | `text` | Sí | Único. 11 dígitos. CUIT y CUIL son el mismo número para una persona empleada (ADR 0010) |
| `fecha_nacimiento` | `date` | Sí | |
| `calle`, `numero`, `piso_departamento` | `text` | Sí | Domicilio |
| `localidad`, `provincia`, `codigo_postal` | `text` | Sí | |
| `telefono`, `email` | `text` | Sí | |
| `banco`, `cbu`, `alias_bancario` | `text` | Sí | `cbu`: 22 dígitos |
| `fecha_ingreso` | `date` | No | |
| `fecha_egreso` | `date` | Sí | Nulo: empleado activo |
| `forma_pago_default_id` | `bigint` | No | FK a `formas_pago`, `on delete restrict` |
| `usuario_id` | `uuid` | Sí | Único. FK a `usuarios`, `on delete set null`. Vínculo con la autogestión |
| `observaciones` | `text` | Sí | |

Restricciones `check`: `dni ~ '^\d{8}$'`, `cuit_cuil IS NULL OR cuit_cuil ~ '^\d{11}$'`, `cbu IS NULL OR cbu ~ '^\d{22}$'`, `fecha_egreso IS NULL OR fecha_egreso > fecha_ingreso`.

TK-39: `empleados` suma `empresa_id bigint not null` (FK a `empresas`) y las unicidades pasan a ser **por empresa**: `(empresa_id, legajo)`, `(empresa_id, dni)`, `(empresa_id, cuit_cuil)`, `(empresa_id, usuario_id)`. La unidad inicial, la categoría y la forma de pago por defecto deben ser de la misma empresa (triggers de coherencia).

En UC-06, el número de legajo se genera con `empleados_legajo_seq`. La función privada `registrar_empleado()` valida el permiso y el alcance, y registra el legajo y las dos asignaciones iniciales con la fecha de ingreso en una transacción. `rrhh_app` no recibe acceso directo a las tablas de legajos y asignaciones en este tramo.

La variante de `registrar_empleado()` que recibe los datos opcionales es el punto de entrada de la aplicación. Si falla un dato opcional, se revierten el legajo y ambas asignaciones; los campos omitidos quedan en `NULL`.

En UC-07, `private.datos_editables_empleado()` y `private.editar_datos_empleado()` exigen `personal:escribir` y acceso al legajo. La actualización enumera los campos personales, de domicilio, contacto y banco permitidos; no modifica legajo, fechas laborales ni asignaciones.

En UC-09, `private.cambiar_unidad_empleado()` bloquea el legajo y valida que la unidad destino esté activa y pertenezca a la empresa. En la misma transacción cierra la asignación abierta en `inicio - 1` y abre la nueva. La restricción de exclusión impide solapamientos.

En UC-12, `private.cambiar_categoria_empleado()` exige `categorias:administrar` y acceso al legajo, toma el mismo bloqueo y valida la categoría activa de la empresa. Cierra la asignación anterior y abre la nueva en la misma transacción.

En UC-08, `private.registrar_baja_empleado()` exige `personal:escribir` y acceso al legajo. Comparte el bloqueo con ambos cambios de asignación y guarda el egreso junto con el cierre inclusivo de las vigencias. Si existe una asignación que empieza después del egreso solicitado, devuelve `EMP-BAJA-INVALIDA` y conserva la historia.

En UC-13, la consulta de listado y la política de lectura directa aplican `private.puede_leer_empleado()`. Exigen un usuario activo con `personal:leer`; un jefe solo ve empleados con asignación vigente en sus unidades, y un empleado solo ve su legajo vinculado. El listado expone nombre, DNI, legajo, fechas laborales y unidad, sin datos de contacto ni de pago. `private.consultar_legajo()` suma `telefono` (TK-49): el listado no lo expone, pero la pestaña Datos del detalle sí lo muestra a quien puede leer el legajo; la edición ya lo persistía por `private.editar_datos_empleado()`.

`private.filtrar_empleados()` aplica el mismo alcance antes de devolver los resultados de búsqueda o los filtros por unidad, categoría y estado. Las opciones de unidad y categoría se obtienen únicamente de los legajos visibles para ese usuario.

En M1.1, `private.buscar_empleados_para_seleccion(busqueda, proposito, pagina, por_pagina)` devuelve una página y el total de coincidencias para elegir un empleado en un formulario. Exige el permiso del propósito (`faltas`, `sanciones`, `vacaciones` o `invitacion`) y replica la elegibilidad que ya tenía cada selector: en faltas y sanciones, ingreso no posterior a hoy y, para el jefe, unidad vigente entre las suyas; en vacaciones, el criterio de `vacaciones_para_solicitar` (el empleado solo se encuentra a sí mismo); en invitación, solo legajos sin usuario vinculado y legibles. La búsqueda es parcial por nombre y apellido con `private.normalizar_texto()` —`lower()` más `unaccent`, declarada `IMMUTABLE`, por lo que si cambian las reglas del diccionario hay que reconstruir los índices que la usen— y parcial por número de legajo como texto, conservando ceros a la izquierda y prefijos. No usa `LIKE` con la entrada del usuario: compara con `strpos` sobre el texto normalizado, parametrizado. No lleva índice trigram: con el volumen actual de legajos el recorrido alcanza y se medirá antes de optimizar. Solo `rrhh_app` puede ejecutarla; la aplicación la invoca dentro de una transacción con `app.usuario_id`.

`private.historia_reciente_legajo()` exige acceso al legajo y devuelve hasta diez asignaciones iniciadas de unidad y categoría. Para un jefe de unidad, limita las asignaciones de unidad a sus unidades y las de categoría a las iniciadas durante una asignación en una de ellas. La consulta no incluye importes ni datos bancarios.

La vista Historia usa `private.historia_asignaciones_legajo()` con los mismos permisos y alcance. Incluye todas las asignaciones visibles, también las programadas; Resumen conserva solo las recientes ya iniciadas.

### `formas_pago`

Catálogo editable. Las tres iniciales son `DEPENDENCIA_100` (100/0), `MIXTO_50_50` (50/50) y `MONOTRIBUTO_100` (0/100).

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas` |
| `codigo` | `text` | No | |
| `nombre` | `text` | No | |
| `porcentaje_rd` | `numeric(5,2)` | No | Parte en relación de dependencia |
| `porcentaje_mt` | `numeric(5,2)` | No | Parte monotributista |
| `activo` | `boolean` | No | Por defecto `true` |

Restricciones: único (`empresa_id`, `codigo`). `check`: ambos porcentajes entre 0 y 100 y su suma igual a 100 (RN-LIQ-02).

La migración carga las tres formas en las empresas existentes. Al crear una empresa, un trigger carga el mismo catálogo en la transacción del alta, incluso sin datos de demostración. En T2.1 se habilita solo la lectura para usuarios y perfiles activos; las escrituras desde la aplicación se incorporan cuando exista la gestión del catálogo.

### `empleado_unidad_negocio` y `empleado_categorias`

Las dos asignaciones tienen la misma forma. Se muestran las columnas de la primera; la segunda cambia `unidad_negocio_id` por `categoria_id`.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empleado_id` | `bigint` | No | FK a `empleados`, `on delete cascade` |
| `unidad_negocio_id` | `bigint` | No | FK a `unidades_negocio`, `on delete restrict` |
| `vigente_desde` | `date` | No | Inclusive |
| `vigente_hasta` | `date` | Sí | Inclusive. Nulo: vigente |
| `motivo` | `text` | Sí | |

Restricciones de cada una:

- `check (vigente_hasta is null or vigente_hasta >= vigente_desde)`.
- Índice único parcial sobre (`empleado_id`) `where vigente_hasta is null`. Garantiza una sola vigente (RN-EMP-05).
- Exclusión de solapamiento (RN-EMP-06):

```sql
constraint empleado_unidad_negocio_sin_solape exclude using gist (
  empleado_id with =,
  daterange(vigente_desde, vigente_hasta, '[]') with &&
);
```

### `establecimientos` y `empleado_asignacion_laboral` (TK-70)

`establecimientos` guarda `empresa_id`, `codigo` (único por empresa), `nombre`, `jurisdiccion` opcional y `activa`. `empleado_asignacion_laboral` guarda por legajo `establecimiento_id` opcional, `regimen` y `fuente` obligatorios, `convenio` y `validado_por` opcionales, `vigente_desde`/`vigente_hasta` y `motivo`, con índice único parcial de una sola vigencia abierta por empleado y el `check` de rango (RN-LAB-01/02). Ambas tablas tienen RLS sin acceso directo; las operaciones (UC-82/83) van por funciones `private.*` que exigen `personal:escribir`/`personal:leer` y la empresa activa, y quedan auditadas (RN-LAB-05). `private.consultar_legajo` suma la columna `regimen_laboral` vigente (nula sin asignación: RN-LAB-03) y `private.historia_asignaciones_legajo` suma los eventos `LABORAL` con el mismo alcance que la categoría (UC-13).

### `tipos_licencia` y `solicitudes_licencia` (TK-73)

`tipos_licencia` guarda por empresa `codigo` (único por empresa), `nombre`, `unidad` (`CORRIDOS`/`HABILES`), `dias` de referencia nullable (variable, p. ej. enfermedad inculpable), `remunerada`, `exige_certificado`, `categoria` (`ESPECIAL`, `ENFERMEDAD_INCULPABLE`, `MATERNIDAD`, `OTRA`) y `activa`; un trigger al crear la empresa siembra los mínimos de la LCT (RN-LIC-01). `solicitudes_licencia` guarda `empleado_id`, `tipo_licencia_id`, `fecha_desde`/`fecha_hasta`, `dias` corridos calculados, `estado` (`estado_solicitud`), `motivo` libre, `certificado_presentado`, `origen` (`PROPIA`/`AUTORIZADA`), solicitante y revisor con fecha, `motivo_rechazo` obligatorio al rechazar y cancelación registrada, con el trigger de transiciones de vacaciones. Ambas tienen RLS sin acceso directo; las operaciones (UC-85 a 89) van por funciones `private.*` (`guardar_tipo_licencia`, `listar_tipos_licencia`, `desactivar_tipo_licencia`, `solicitar_licencia`, `aprobar_licencia`, `rechazar_licencia`, `cancelar_licencia`, `licencias_en_revision`, `licencias_propias`, `novedades_inicio_licencias`) que exigen el permiso del módulo, validan alcance (el jefe sin motivo ni resolución de tipos con certificado, RN-LIC-03/04) y quedan auditadas; `private.buscar_empleados_para_seleccion` suma el propósito `licencias` para la carga autorizada.

### `recibos_emitidos` y `recibos_entregas` (TK-74)

`recibos_emitidos` guarda por línea pagada `empresa_id`, `linea_planilla_id`, `empleado_id`, `version` (única por línea), el `contenido` JSON completo del documento (snapshot del art. 138), su `huella` SHA-256 y quién/cuándo emitió. `recibos_entregas` guarda por recibo y empleado el `medio` (`WEB`, `CORREO`, `PAPEL`, único por recibo+empleado+medio), la `firma_modalidad` (`SIN_FIRMA`, `LECTURA_WEB`, `ESCRITA`), `incidencia`, quién la registró, `entregada_a` y `leida_en`. Ambas tienen RLS sin acceso directo; las operaciones (UC-90/91) van por funciones `private.*` (`emitir_recibo`, `listar_lineas_emitibles`, `registrar_entrega_manual`, `registrar_entrega_web`, `mis_recibos`) que exigen el permiso del módulo y quedan auditadas. `private.legajo_para_recibos` suma la rama de exempleado con egreso (RN-REC-04).

### `validaciones_servicio_independiente` y `pagos_servicio_independiente` (TK-75)

`validaciones_servicio_independiente` guarda por empleado `vigente_desde`/`vigente_hasta` (índice único parcial de una sola vigencia abierta), `fuente` obligatoria, `validado_por`, `motivo` y quién la registró (RN-MIX-01). `pagos_servicio_independiente` guarda por empresa y empleado `fecha`, `importe` en centavos mayor que cero, `comprobante_tipo`/`comprobante_numero` y `concepto` obligatorios (RN-MIX-03). Ambas tienen RLS sin acceso directo; las operaciones (UC-92/93) van por funciones `private.*` (`guardar_validacion_servicio`, `validaciones_servicio_vigentes`, `estado_servicio_independiente`, `registrar_pago_servicio`, `listar_pagos_servicio`) y quedan auditadas. `private.consultar_legajo` suma `forma_pago`, `porcentaje_mt` y `servicio_validado` para la advertencia del caso dudoso (RN-MIX-04), y `private.buscar_empleados_para_seleccion` suma el propósito `servicios` (solo legajos con validación vigente). La generación de planillas consulta `validaciones_servicio_vigentes` y bloquea las líneas nuevas con parte monotributista sin validar (RN-MIX-02); las líneas históricas no se tocan (RN-MIX-05).

### `exportaciones_estudio`, `importaciones_estudio`, `resultados_importados` y `rectificativas_conciliacion` (TK-76)

`exportaciones_estudio` guarda por período `version` (única por período), `huella` SHA-256 del CSV v1, `resumen` y quién la generó (RN-CON-01). `importaciones_estudio` guarda `archivo_huella` única por empresa, `filas` e importador (RN-CON-02). `resultados_importados` guarda por importación y legajo `neto_oficial` y `aportes_oficial` en centavos, `estado` (`OK`, `RECHAZADO`, `DIFERENCIA`), `constancia_numero`, `observacion` y la `diferencia` contra la línea al importar. `rectificativas_conciliacion` guarda por resultado `importe` en centavos distinto de cero y `motivo` obligatorio, solo sobre planillas pagadas (RN-CON-04). Las cuatro tienen RLS sin acceso directo; las operaciones (UC-94 a 96) van por funciones `private.*` (`datos_conciliacion`, `registrar_exportacion_estudio`, `registrar_importacion_estudio`, `resumen_conciliacion`, `registrar_rectificativa`) y quedan auditadas.

### `vinculos_empleado` y `certificados_entregados` (TK-77)

`empleados` suma `registracion_estado` (`PENDIENTE`/`REGISTRADA`), `registracion_constancia`, `registrada_en` y `fin_prueba` (trigger `BEFORE INSERT` que fija el fin del período de prueba base a los 6 meses del ingreso para legajos sin egreso, RN-LEG-02/03). `vinculos_empleado` guarda por empleado `desde`/`hasta` (índice único parcial de un solo vínculo abierto), `motivo_baja` y quién lo registró; un trigger al insertar el legajo abre el primer vínculo y otro al fijar el egreso lo cierra (RN-LEG-01). `certificados_entregados` guarda por empleado `tipo` (`TRABAJO`, `SEGURIDAD_SOCIAL`, `CAPACITACIONES`, `COMPLETO`), `canal` (`FISICO_SEDE`, `DIGITAL`, `ARCA_WEB`), `fecha_entrega` y `evidencia` opcional (RN-LEG-05). Ambas tablas tienen RLS sin acceso directo; las operaciones (UC-97 a 100) van por funciones `private.*` (`registrar_reingreso`, `guardar_constancia_registracion`, `registrar_entrega_certificado`, `pendientes_legajo`, `vencimiento_certificado`) que exigen el permiso de personal y quedan auditadas. `private.consultar_legajo` suma registración, fin de prueba y `antiguedad_reconocida_dias` calculada desde los vínculos cerrados con el límite de 2 años del art. 18.

### `categorias`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas`. Las categorías se comparten entre todas las unidades de negocio |
| `codigo` | `text` | No | |
| `nombre` | `text` | No | |
| `modalidad` | `modalidad_categoria` | No | `MENSUAL` o `HORARIA` |
| `activa` | `boolean` | No | Por defecto `true` |
| `observaciones` | `text` | Sí | |

Restricciones: único (`empresa_id`, `codigo`).

### `categoria_precios`

El historial de cambios de importe. Cada fila es un precio con vigencia.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `categoria_id` | `bigint` | No | FK a `categorias`, `on delete cascade` |
| `importe` | `numeric(12,2)` | No | Mensual o por hora según la modalidad |
| `vigente_desde` | `date` | No | Siempre día 1 de un mes (RN-CAT-03) |
| `vigente_hasta` | `date` | Sí | Nulo: precio vigente |
| `motivo` | `text` | Sí | |

Restricciones:

- `check (importe > 0 and importe <> 'NaN'::numeric)` (RN-CAT-06) y `check` de rango válido.
- Índice único parcial sobre (`categoria_id`) `where vigente_hasta is null` (RN-CAT-05).
- Exclusión de solapamiento sobre (`categoria_id`, rango de vigencia) (RN-CAT-05).
- Trigger `proteger_historial`: para cerrar un precio solo permite asignar `vigente_hasta`; para corregir el precio abierto (UC-10) permite `importe` y `vigente_desde` solo si ninguna línea de planilla usa el precio (`CAT-PRECIO-EN-USO`). Un precio ya cerrado no admite actualización ni borrado, incluso por cascada (RN-CAT-07).

En UC-10, `rrhh_app` inserta la categoría y su primer precio en una sola transacción. RLS exige `categorias:administrar` y usuario y perfil activos. El importe entra como centavos enteros y se convierte a `numeric(12,2)` en PostgreSQL.En UC-11, `private.bloquear_categoria_para_precio()` comprueba el permiso vigente y bloquea la fila de la categoría. La transacción cierra el precio previo el día anterior al nuevo inicio e inserta el siguiente precio. `rrhh_app` solo puede actualizar `vigente_hasta` de un precio abierto mediante la política de cierre; si falla el nuevo precio, se revierte también el cierre.

En la edición de UC-10, la misma función bloquea la categoría mientras la transacción corrige `nombre` y, si vienen, el `importe` y el `vigente_desde` del precio abierto. `rrhh_app` tiene `UPDATE (nombre)` sobre `categorias` (política `categorias_edicion`, con `categorias:administrar`) y `UPDATE (importe, vigente_desde)` sobre `categoria_precios` (política `categoria_precios_correccion`, que exige precio abierto). `private.precio_categoria_en_uso()` comprueba el permiso y si alguna línea de planilla referencia el precio; el trigger `proteger_historial` repite esa guarda en la base. La fecha corregida no puede solapar al precio cerrado anterior. La consulta del historial expone si cada precio está en uso con la misma función: es un dato derivado de `lineas_planilla`, sin cambios de esquema (M1.3). Cualquier línea que referencia el precio —incluso en borrador— lo protege (RN-CAT-07), y el nombre de la categoría se puede actualizar sin tocar el precio. La advertencia retroactiva de UC-11 usa `private.ultimo_dia_periodo_pagado()`, que solo cuenta planillas `PAGADA` (RN-CAT-08).

### `empleado_horarios`, `empleado_horario_reglas`, `empleado_horario_excepciones` y `empleado_horario_tramos`

Horarios por empleado (M2.1, UC-41). Cada vigencia agrupa reglas semanales y mensuales con sus tramos, y excepciones por fecha con los tramos propios o sin jornada.

`empleado_horarios`:

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empleado_id` | `bigint` | No | FK a `empleados`, `on delete cascade` |
| `vigente_desde` | `date` | No | Inclusive. Ancla del ciclo (RN-HOR-04) |
| `vigente_hasta` | `date` | Sí | Inclusive. Nulo: vigente |
| `semanas_ciclo` | `smallint` | No | 1 a 26. 1 = semanal fijo |
| `motivo` | `text` | Sí | |

Restricciones: `check` de rango válido y de ciclo; índice único parcial sobre (`empleado_id`) `where vigente_hasta is null` y exclusión de solapamiento por `daterange` (RN-HOR-01); índice (`empleado_id`, `vigente_desde`).

`empleado_horario_reglas`:

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `horario_id` | `bigint` | No | FK a `empleado_horarios`, `on delete cascade` |
| `tipo` | `horario_regla_tipo` | No | `SEMANAL` o `MENSUAL` |
| `dia_semana` | `smallint` | No | 1 = lunes … 7 = domingo |
| `semana_ciclo` | `smallint` | Sí | Semana del ciclo (1 a `semanas_ciclo`); solo `SEMANAL` |
| `ocurrencia` | `smallint` | Sí | N-ésima ocurrencia en el mes (1 a 5); solo `MENSUAL` |

Restricciones: `check` de día válido y de coherencia del tipo (semana u ocurrencia según corresponda); unicidad `nulls not distinct` sobre (`horario_id`, `tipo`, `dia_semana`, `semana_ciclo`, `ocurrencia`) para no duplicar reglas (RN-HOR-02 y RN-HOR-05).

`empleado_horario_excepciones`: `id`, `horario_id` (FK en cascada), `fecha` y `sin_jornada` (booleano). Unicidad (`horario_id`, `fecha`): una excepción por fecha (RN-HOR-08).

`empleado_horario_tramos`: `id`, `regla_id` o `excepcion_id` (exactamente uno de los dos, ambos FK en cascada), `minuto_desde` (0 a 1439) y `minuto_hasta` (1 a 1440; 1440 = 24:00). `hasta <= desde` significa que el tramo cruza la medianoche (RN-HOR-03). Checks: rango de minutos, tramo no vacío y un solo padre.

Escritura por funciones `private` (segunda barrera de permisos y alcance): `private.guardar_horario_empleado(bigint, jsonb)` cierra la vigencia abierta y guarda la nueva con reglas, tramos y excepciones en una sola transacción; `private.excepcion_horario(bigint, date, boolean, jsonb)` agrega o reemplaza la excepción de una fecha sobre la vigencia abierta; `private.quitar_excepcion_horario(bigint, date)` la quita. Lectura directa con RLS a través de `private.horario_empleado_visible(bigint)`, que encapsula `private.puede_leer_empleado`. Triggers `private.fn_auditar()` en las cuatro tablas (RN-HOR-10, RN-AUD-02).

### `empleado_documentos`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empleado_id` | `bigint` | No | FK a `empleados`, `on delete cascade` |
| `titulo` | `text` | No | |
| `tipo_documento` | `text` | Sí | |
| `storage_path` | `text` | No | Único. Ruta en el bucket `legajo-documentos` |
| `nombre_archivo` | `text` | No | |
| `mime_type` | `text` | No | |
| `tamano_bytes` | `integer` | No | Máximo 10485760 |
| `subido_por` | `uuid` | Sí | FK a `usuarios` |

`clasificacion` es obligatoria y admite `PENDIENTE` (valor inicial, también para adjuntos históricos), `SENSIBLE` o `NO_SENSIBLE`. El `tipo_documento` de texto libre no determina el acceso. `private.clasificar_documento_legajo` aplica RN-EMP-13 y audita cambios efectivos. Los archivos no vencen automáticamente; ADMIN o RRHH pueden iniciar la eliminación manual (UC-79, ADR 0024).

Conservación y solicitudes del titular (TK-88, UC-80/81, RN-DOC-02/03, ADR 0026): `private.bloqueos_conservacion_documentos` guarda `empresa_id`, `empleado_id` (FK a `empleados` en cascada), `creado_por` y `levantado_por` como FK compuestas a la membresía de esa empresa, `tipo_documento` (`LEGAJO`/`CERTIFICADO`), `documento_id` sin FK genérica porque puede apuntar a cualquiera de las dos tablas de adjuntos, motivo de creación y de levantamiento de 1 a 500 caracteres tras `btrim`, y fechas de ambas decisiones. Un índice único parcial admite un solo bloqueo activo por tipo y documento. `private.solicitudes_titulares_documentos` guarda empresa, empleado y usuario titular (FK compuesta a la membresía), tipo `ACCESO`/`RECTIFICACION`/`SUPRESION`, documento opcional (tipo e id coherentes, sin FK genérica), estado `PENDIENTE`/`ATENDIDA` y actor/fecha de atención. Ambas tablas tienen RLS activa y ningún acceso directo de `rrhh_app` ni de la API: solo ejecutan sus funciones `private.*` otorgadas a `rrhh_app`, con empresa exacta del actor y bloqueo de fila del documento o de la solicitud. `private.registrar_bloqueo_conservacion_documento`, `private.levantar_bloqueo_conservacion_documento` y `private.listar_bloqueos_conservacion_documentos` aplican UC-80; `private.crear_solicitud_titular_documento`, `private.listar_solicitudes_titulares_mcp` y `private.atender_solicitud_titular_documento` aplican UC-81. Los motivos solo salen por el listado de UC-80, restringido a ADMIN/RRHH; `private.listar_documentos_legajo` y `private.certificados_de_falta` solo agregan `bloqueadoConservacion=true` cuando hay un bloqueo activo.

## 5. Disciplina

```mermaid
erDiagram
    TIPOS_FALTA {
        bigint id PK
        bigint empresa_id FK
        text codigo
        text nombre
        boolean descuenta_sueldo
        boolean exige_certificado
    }
    FALTAS {
        bigint id PK
        bigint empleado_id FK
        bigint tipo_falta_id FK
        boolean descuenta_sueldo
        boolean exige_certificado
        date fecha_desde
        date fecha_hasta
        estado_justificacion estado_justificacion
        text justificacion
        uuid revisada_por FK
        timestamptz revisada_en
    }
    FALTA_ADJUNTOS {
        bigint id PK
        bigint falta_id FK
        text storage_path UK
        integer tamano_bytes
    }
    NIVELES_SANCION {
        bigint id PK
        bigint empresa_id FK
        text codigo
        smallint peso_riesgo
        smallint vigencia_meses
    }
    SANCIONES {
        bigint id PK
        bigint empleado_id FK
        bigint nivel_sancion_id FK
        date fecha_hecho
        date fecha_aplicacion
        date vencimiento_en
        estado_sancion estado
        bigint falta_origen_id FK
    }
    SANCION_ADJUNTOS {
        bigint id PK
        bigint sancion_id FK
        text storage_path UK
    }
    TIPOS_FALTA ||--o{ FALTAS : "clasifica"
    FALTAS ||--o{ FALTA_ADJUNTOS : "respalda"
    NIVELES_SANCION ||--o{ SANCIONES : "califica"
    SANCIONES ||--o{ SANCION_ADJUNTOS : "evidencia"
    FALTAS |o--o{ SANCIONES : "origina"
```

### `tipos_falta`

Catálogo. Valores iniciales a definir por RRHH. El sistema propone `INJUSTIFICADA`, `ENFERMEDAD`, `MOTIVO_PARTICULAR` y `DUELLO`.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas` |
| `codigo` | `text` | No | |
| `nombre` | `text` | No | |
| `descuenta_sueldo` | `boolean` | No | Si descuenta cuando no está justificada (RN-FAL-04). Se copia a la falta al registrarse (ADR 0011) |
| `exige_certificado` | `boolean` | No | Por defecto `false` (RN-FAL-05). Se copia a la falta al registrarse (ADR 0011) |
| `activo` | `boolean` | No | Por defecto `true` |

Restricciones: único (`empresa_id`, `codigo`).

### `faltas`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `empleado_id` | `bigint` | No | | FK a `empleados`, `on delete restrict` |
| `tipo_falta_id` | `bigint` | No | | FK a `tipos_falta`, `on delete restrict` |
| `descuenta_sueldo` | `boolean` | No | `false` | Condición copiada del tipo al registrar la falta (RN-FAL-04); no cambia si después cambia el tipo (ADR 0011) |
| `exige_certificado` | `boolean` | No | `false` | Condición copiada del tipo al registrar la falta (RN-FAL-05); no cambia si después cambia el tipo (ADR 0011) |
| `fecha_desde` | `date` | No | | |
| `fecha_hasta` | `date` | No | | |
| `estado_justificacion` | `estado_justificacion` | No | `SIN_JUSTIFICAR` | |
| `justificacion` | `text` | Sí | | Texto del empleado |
| `observaciones` | `text` | Sí | | Texto de quien registra |
| `revisada_por` | `uuid` | Sí | | FK a `usuarios` |
| `revisada_en` | `timestamptz` | Sí | | |
| `motivo_rechazo` | `text` | Sí | | Obligatorio si está rechazada |

Restricciones:

- `check (fecha_hasta >= fecha_desde)`.
- `check (estado_justificacion = 'SIN_JUSTIFICAR' or justificacion is not null)`.
- `check ((estado_justificacion = 'RECHAZADA') = (motivo_rechazo is not null))`.
- Exclusión de solapamiento sobre (`empleado_id`, rango de fechas) (RN-FAL-03):

```sql
constraint faltas_sin_solape exclude using gist (
  empleado_id with =,
  daterange(fecha_desde, fecha_hasta, '[]') with &&
);
```

- Trigger de transiciones válidas de `estado_justificacion`.
- Índices: (`empleado_id`, `fecha_desde`) y (`estado_justificacion`).

En UC-19, `private.detalle_revision_falta(bigint)` devuelve el detalle para revisión solo a quien tiene `faltas:revisar` activo sobre un legajo de la empresa activa: ADMIN y RRHH en toda la empresa, o el jefe de la unidad vigente del empleado (TK-45; antes ADMIN quedaba fuera y la pantalla respondía «No encontrado»). Resolver la justificación con `private.revisar_justificacion()` sigue exigiendo perfil RRHH o JEFE_UNIDAD (RN-FAL-06).

En UC-18, `private.falta_para_justificar(bigint)` devuelve la condición guardada y el estado solo a quien tiene `faltas:justificar` activo sobre un legajo de la empresa activa: el titular (`empleados.usuario_id = actor.id`, cualquier perfil), o ADMIN y RRHH sobre cualquier falta de esa empresa (TK-47, ADR 0018; reemplaza a `falta_propia_para_justificar`, que solo aceptaba al titular). `private.justificar_falta()` aplica el mismo alcance al escribir, bloquea la fila y valida estado (RN-FAL-07), texto y certificado (RN-FAL-05); el adjunto guarda al actor en `subido_por`. Adjuntar no habilita a leer el archivo: el listado y el enlace firmado del certificado (vista previa o descarga) exigen además perfil `ADMIN` o `RRHH` con `disciplina:leer` activo sobre la empresa activa de la falta (TK-72, RN-FAL-14, ADR 0024); el titular, el jefe de unidad y Finanzas quedan sin listado ni enlace aunque hayan adjuntado el certificado.

### `falta_adjuntos`

La tabla `sancion_adjuntos` y su vínculo a `sanciones` son diseño pendiente. La implementación vigente solo tiene adjuntos para `faltas` en este módulo.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `falta_id` | `bigint` | No | FK a `faltas`, `on delete cascade` |
| `storage_path` | `text` | No | Único |
| `nombre_archivo` | `text` | No | |
| `mime_type` | `text` | No | |
| `tamano_bytes` | `integer` | No | Máximo 10485760 |
| `subido_por` | `uuid` | Sí | FK a `usuarios` |

Lectura de `falta_adjuntos` (TK-72, RN-FAL-14, ADR 0024): el listado (`private.certificados_de_falta`) y el enlace firmado de vista previa o descarga (`private.certificado_falta_para_enlace`), gateados por `private.puede_leer_certificados_falta`, solo autorizan a un usuario activo con perfil `ADMIN` o `RRHH`, `disciplina:leer` y membresía activa sobre la empresa activa de la falta. La escritura por UC-18 no cambia. Sin esa autorización no se devuelve listado ni `storage_path` para firmar la URL. El borrado por UC-79 pasa además por la barrera de UC-80: `private.preparar_borrado_documento` devuelve `DOC-CONSERVACION` sin ruta si hay bloqueo activo, y `private.confirmar_borrado_documento` devuelve falso sin auditar ni borrar metadatos si el bloqueo se registró con la operación ya preparada.

### `niveles_sancion`

Catálogo. El sistema propone cuatro niveles iniciales; RRHH los ajusta.

| código | nombre | `peso_riesgo` | `vigencia_meses` |
|---|---|---|---|
| `LEVE` | Leve | 1 | 6 |
| `MEDIA` | Media | 2 | 12 |
| `GRAVE` | Grave | 3 | 18 |
| `GRAVISIMA` | Gravísima | 4 | 24 |

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas` |
| `codigo` | `text` | No | |
| `nombre` | `text` | No | |
| `peso_riesgo` | `smallint` | No | Mayor que cero |
| `vigencia_meses` | `smallint` | No | Mayor que cero |
| `activo` | `boolean` | No | Por defecto `true` |

Restricciones: único (`empresa_id`, `codigo`).

### `sanciones`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `empleado_id` | `bigint` | No | | FK a `empleados`, `on delete restrict` |
| `nivel_sancion_id` | `bigint` | No | | FK a `niveles_sancion`, `on delete restrict` |
| `fecha_hecho` | `date` | No | | |
| `fecha_aplicacion` | `date` | No | | |
| `titulo` | `text` | No | | Motivo breve |
| `descripcion` | `text` | Sí | | |
| `estado` | `estado_sancion` | No | `VIGENTE` | |
| `vencimiento_en` | `date` | No | | Se calcula al crear y no cambia (RN-SAN-03) |
| `falta_origen_id` | `bigint` | Sí | | FK a `faltas`, `on delete set null` |
| `impuesta_por` | `uuid` | No | | FK a `usuarios` |
| `anulada_por` | `uuid` | Sí | | FK a `usuarios` |
| `motivo_anulacion` | `text` | Sí | | Obligatorio si está anulada |

Restricciones:

- `check (fecha_aplicacion >= fecha_hecho)`.
- `check ((estado = 'ANULADA') = (motivo_anulacion is not null))`.
- Trigger: una sanción anulada no vuelve a estar vigente.
- Índices: (`empleado_id`, `fecha_aplicacion`), (`nivel_sancion_id`) y (`estado`, `vencimiento_en`).

## 6. Vacaciones

```mermaid
erDiagram
    ESCALAS_ANTIGUEDAD {
        bigint id PK
        bigint empresa_id FK
        smallint anios_desde
        smallint anios_hasta
        smallint dias
    }
    VACACIONES_SALDOS {
        bigint id PK
        bigint empleado_id FK
        smallint anio_periodo
        smallint dias_corresponden
        smallint anios_antiguedad
        smallint dias_trabajados
    }
    SOLICITUDES_VACACIONES {
        bigint id PK
        bigint empleado_id FK
        smallint anio_periodo
        date fecha_desde
        date fecha_hasta
        smallint dias
        estado_solicitud estado
        uuid revisada_por FK
        uuid cancelada_por FK
    }
    EMPLEADOS ||--o{ VACACIONES_SALDOS : "acumula"
    EMPLEADOS ||--o{ SOLICITUDES_VACACIONES : "pide"
```

### `escalas_antiguedad`

Valores iniciales, según el régimen general argentino. **A validar con el convenio de la empresa.**

| `anios_desde` | `anios_hasta` | `dias` |
|---|---|---|
| 0 | 5 | 14 |
| 6 | 10 | 21 |
| 11 | 20 | 28 |
| 21 | nulo | 35 |

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas` |
| `anios_desde` | `smallint` | No | Mayor o igual que cero |
| `anios_hasta` | `smallint` | Sí | Nulo: sin tope. Mayor que `anios_desde` |
| `dias` | `smallint` | No | Mayor que cero |

Restricciones: exclusión de solapamiento por empresa sobre el rango inclusivo de años (RN-VAC-01). UC-22 y `private.reemplazar_escala_antiguedad()` exigen cobertura continua desde cero y un último tramo sin tope. La función verifica `vacaciones:administrar`, bloquea la empresa y reemplaza todos sus tramos en una transacción.

Al insertar una empresa, el trigger `inicializar_escala_antiguedad` carga los cuatro tramos iniciales con `private.cargar_escala_antiguedad_inicial(...)`, que no pisa una escala ya cargada (TK-46, ADR 0017; límites del art. 150 desde TK-71, ADR 0028). Aplica al alta del super admin y a las empresas del seed; RRHH puede reemplazarla después con UC-22.

**Solicitudes (TK-71):** `solicitudes_vacaciones` suma `excepcion` (texto de la excepción documentada de ventana/tramo, RN-VAC-05/06), `aviso_fecha` y `aviso_medio` (notificación escrita del inicio registrada al aprobar, RN-VAC-17, con check de completitud). `private.solicitar_vacaciones(objetivo, periodo, desde, hasta, comentario, excepcion)` y `private.aprobar_solicitud_vacaciones(solicitud, aviso_fecha, aviso_medio)` validan la ventana 1 oct–30 abr y el tramo mínimo de 7 días en la base. `private.novedades_inicio_vacaciones(desde, hasta)` (UC-84, `vacaciones:administrar`) lista los inicios de goce aprobados en el período (RN-VAC-18).

### `vacaciones_saldos`

Una fila por empleado y período vacacional. De solo inserción una vez calculada, si ya tiene solicitudes aprobadas (RN-VAC-12).

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empleado_id` | `bigint` | No | FK a `empleados`, `on delete cascade` |
| `anio_periodo` | `smallint` | No | Ejemplo: `2026` |
| `dias_corresponden` | `smallint` | No | Mayor o igual que cero |
| `anios_antiguedad` | `smallint` | No | Con que se calculó |
| `dias_trabajados` | `smallint` | No | Con que se calculó |
| `calculado_por` | `uuid` | Sí | FK a `usuarios` |
| `calculado_en` | `timestamptz` | No | Por defecto `now()` |

Restricciones: único (`empleado_id`, `anio_periodo`).

### `solicitudes_vacaciones`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `empleado_id` | `bigint` | No | | FK a `empleados`, `on delete restrict` |
| `anio_periodo` | `smallint` | No | | Saldo que descuenta |
| `fecha_desde` | `date` | No | | |
| `fecha_hasta` | `date` | No | | |
| `dias` | `smallint` | No | | Días corridos, incluidas ambas fechas |
| `estado` | `estado_solicitud` | No | `SOLICITADA` | |
| `comentario_solicitud` | `text` | Sí | | |
| `solicitada_por` | `uuid` | Sí | | FK a `usuarios`. Quién cargó la solicitud (M1.4): el propio empleado en autogestión, o Admin/RRHH cuando cargan para otro. Nulo en las solicitudes anteriores a la migración de M1.4 |
| `solicitada_en` | `timestamptz` | Sí | | Cuándo se cargó |
| `revisada_por` | `uuid` | Sí | | FK a `usuarios` |
| `revisada_en` | `timestamptz` | Sí | | |
| `motivo_rechazo` | `text` | Sí | | Obligatorio si está rechazada |
| `cancelada_por` | `uuid` | Sí | | FK a `usuarios` |
| `cancelada_en` | `timestamptz` | Sí | | |
| `comentario_cancelacion` | `text` | Sí | | |

Restricciones:

- `check (fecha_hasta >= fecha_desde)` y `check (dias = fecha_hasta - fecha_desde + 1)` (RN-VAC-07).
- `check ((estado = 'RECHAZADA') = (motivo_rechazo is not null))`.
- Trigger de transiciones válidas de `estado`.
- Índices: (`empleado_id`, `anio_periodo`), (`empleado_id`, `estado`, `fecha_desde`) y (`solicitada_por`).
- En M1.4, `private.solicitar_vacaciones()` inserta `solicitada_por`/`solicitada_en` desde el actor de `contexto_usuario()`: queda auditado quién hizo la carga y para qué empleado (`empleado_id`), también cuando Admin o RRHH cargan para otro. La carga queda siempre `SOLICITADA` (pendiente) y sigue el flujo de revisión vigente (UC-25), que al aprobar revalida saldo y solapamiento.

### Grupos de cobertura (M3.1, diseño aprobado para implementar)

Datos requeridos: grupo por empresa con nombre único, cobertura mínima mayor que cero y estado; integrantes sin duplicar por grupo; y auditoría de cada alta, edición o baja de grupo/integrante. Admin y RRHH configuran con `vacaciones:administrar`; la pertenencia es manual y nunca se infiere de la categoría.

El cálculo de advertencia usa las jornadas programadas de M2.1: por cada fecha con jornada, compara la cobertura mínima con los integrantes disponibles según vacaciones aprobadas. Las pendientes también advierten. Otras ausencias no cuentan. La advertencia se calcula al solicitar y al aprobar dentro de la misma transacción de la decisión, bloqueando los grupos afectados para serializar aprobaciones simultáneas; nunca devuelve un error de bloqueo. Solo expone fechas, grupo y cantidades dentro del alcance del actor. Al activar o cambiar una regla se informan los conflictos preexistentes sin modificar solicitudes aprobadas.

## 7. Liquidación

```mermaid
erDiagram
    PERIODOS_LIQUIDACION {
        bigint id PK
        bigint empresa_id FK
        smallint anio
        smallint mes
        date fecha_desde
        date fecha_hasta
    }
    CARGAS_HORARIAS {
        bigint id PK
        bigint empleado_id FK
        bigint periodo_id FK
        numeric horas
    }
    CONCEPTOS {
        bigint id PK
        bigint empresa_id FK
        text codigo
        tipo_concepto tipo
        smallint orden
    }
    CONCEPTOS_VALORES {
        bigint id PK
        bigint concepto_id FK
        numeric tasa
        date vigente_desde
        date vigente_hasta
    }
    PLANILLAS {
        bigint id PK
        bigint periodo_id UK
        estado_planilla estado
        date pagada_en
        numeric total_neto_pagar
        numeric total_costo_laboral
    }
    LINEAS_PLANILLA {
        bigint id PK
        bigint planilla_id FK
        bigint empleado_id FK
        bigint unidad_negocio_id FK
        bigint categoria_precio_id FK
        bigint forma_pago_id FK
        estado_linea estado
        numeric neto_pagar
        numeric costo_laboral
        jsonb alertas
    }
    LINEAS_CONCEPTOS {
        bigint id PK
        bigint linea_planilla_id FK
        bigint concepto_id FK
        tipo_detalle tipo
        numeric base
        numeric tasa
        numeric importe
    }
    PERIODOS_LIQUIDACION ||--|| PLANILLAS : "se liquida en"
    EMPLEADOS ||--o{ CARGAS_HORARIAS : "declara"
    PERIODOS_LIQUIDACION ||--o{ CARGAS_HORARIAS : "corresponde a"
    CONCEPTOS ||--o{ CONCEPTOS_VALORES : "toma"
    PLANILLAS ||--o{ LINEAS_PLANILLA : "contiene"
    LINEAS_PLANILLA ||--o{ LINEAS_CONCEPTOS : "se desglosa en"
    CONCEPTOS |o--o{ LINEAS_CONCEPTOS : "explica"
```

### `periodos_liquidacion`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas` |
| `anio` | `smallint` | No | |
| `mes` | `smallint` | No | De 1 a 12 |
| `fecha_desde` | `date` | No | Primer día del mes |
| `fecha_hasta` | `date` | No | Último día del mes |

Restricciones: único (`empresa_id`, `anio`, `mes`), `check (mes between 1 and 12)`.

### `cargas_horarias`

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empleado_id` | `bigint` | No | FK a `empleados`, `on delete cascade` |
| `periodo_id` | `bigint` | No | FK a `periodos_liquidacion`, `on delete restrict` |
| `horas` | `numeric(8,2)` | No | Mayor o igual que cero, hasta dos decimales (RN-LIQ-03) |
| `origen` | `origen_horas` | No | `HORARIO` o `MANUAL`; por defecto `MANUAL` en cargas históricas |
| `observaciones` | `text` | Sí | |
| `motivo` | `text` | Sí | Motivo obligatorio al confirmar o corregir desde M2.3 |
| `cargado_por` | `uuid` | Sí | FK a `usuarios` |
| `corregido_por` | `uuid` | Sí | FK a `usuarios` |
| `corregido_en` | `timestamptz` | Sí | |

Restricciones: único (`empleado_id`, `periodo_id`); `check` de horas no negativas y de motivo no vacío cuando existe. La escritura va por `private.guardar_carga_horas()`, que exige `horas:cargar` y alcance, bloquea la carga si el período tiene una planilla `PAGADA` y marca el origen según exista o no horario (RN-LIQ-30 a RN-LIQ-32). La lectura usa RLS a través de `private.empleado_visible_horas(bigint)`; trigger `private.fn_auditar()` (RN-AUD-02).

### `recargos_horas`

Recargos configurables por empresa y tipo de día (M2.3, UC-43, RN-LIQ-26): `HABIL`, `SABADO`, `DOMINGO` y `FERIADO`.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas`, `on delete cascade` |
| `tipo` | `recargo_horas_tipo` | No | Tipo de día |
| `tasa_milesimas` | `integer` | No | 0 a 100000 (0 % a 100 %); 50000 = 50 % |
| `vigente_desde` | `date` | No | |
| `vigente_hasta` | `date` | Sí | Nulo: vigente; al guardar el siguiente se cierra el día previo |
| `motivo` | `text` | Sí | |

Restricciones: una sola vigencia abierta por (`empresa_id`, `tipo`), rangos sin solape y checks de tasa y rango. `private.guardar_recargo_horas()` exige `conceptos:administrar`, bloquea el tipo y cierra el vigente en la misma transacción. Al crear una empresa, un trigger carga los valores iniciales del art. 201 de la LCT con advertencia de validación del contador. Lectura con RLS a través de `private.recargos_visibles()`; trigger `private.fn_auditar()` (RN-AUD-02).

### `horas_adicionales`

Horas adicionales por empleado y fecha (M2.2, UC-42). M2.3 las clasifica por recargo vigente y estima su importe solo para categoría horaria con precio; todavía no entran como importe en la planilla hasta M4.1/M4.2 (RN-HOR-12, RN-LIQ-26).

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empleado_id` | `bigint` | No | FK a `empleados`, `on delete cascade` |
| `fecha` | `date` | No | |
| `modo` | `horas_adicionales_modo` | No | `MINUTOS` o `TRAMO` |
| `minutos` | `smallint` | Sí | 1 a 1440; solo modo `MINUTOS` |
| `tramo_desde` | `smallint` | Sí | 0 a 1439; solo modo `TRAMO` |
| `tramo_hasta` | `smallint` | Sí | 1 a 1440; solo modo `TRAMO`; menor o igual a `tramo_desde` cruza medianoche |
| `motivo` | `text` | No | |

Restricciones: `check` de coherencia del modo (minutos o tramo, nunca ambos) y de motivo no vacío; unicidad `nulls not distinct` sobre (`empleado_id`, `fecha`, `modo`, `minutos`, `tramo_desde`, `tramo_hasta`) que rechaza la carga idéntica por reintento (RN-HOR-11). El solape de tramos de una fecha lo verifica `private.guardar_horas_adicionales()` con segmentos, porque un tramo cruzado no se expresa como rango simple. Escritura por esa función (permiso `horas:cargar`, un jefe solo su unidad); lectura con RLS a través de `private.horas_adicionales_visible(bigint)`; trigger `private.fn_auditar()` (RN-HOR-12, RN-AUD-02).

### `conceptos` y `conceptos_valores`

Catálogo de aportes y contribuciones. **El sistema no trae tasas.** Las carga Finanzas y las valida un contador. El sistema propone los códigos `JUBILACION`, `INSSJP`, `OBRA_SOCIAL`, `SINDICATO` (aportes) y sus contribuciones correspondientes.

| `conceptos` | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `empresa_id` | `bigint` | No | FK a `empresas` |
| `codigo` | `text` | No | |
| `nombre` | `text` | No | |
| `tipo` | `tipo_concepto` | No | `APORTE` o `CONTRIBUCION` |
| `orden` | `smallint` | No | Orden en el detalle de la línea |
| `activo` | `boolean` | No | Por defecto `true` |

| `conceptos_valores` | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | `bigint identity` | No | PK |
| `concepto_id` | `bigint` | No | FK a `conceptos`, `on delete cascade` |
| `tasa` | `numeric(6,3)` | No | Porcentaje, entre 0 y 100 (RN-LIQ-04) |
| `vigente_desde` | `date` | No | Día 1 de un mes |
| `vigente_hasta` | `date` | Sí | Nulo: vigente |

Restricciones de `conceptos`: único (`empresa_id`, `codigo`). De `conceptos_valores`: índice único parcial vigente, exclusión de solapamiento y trigger `proteger_historial`.

**Diseño aprobado M4.1/M4.2 (a implementar):** cada valor vigente debe poder expresar, además de la tasa actual, etapa (`BRUTO` o `NETO`), base (`BRUTO_SIN_FALTAS`, `BRUTO_CON_FALTAS` o `SALARIO_BASICO`), forma (fijo en centavos o porcentaje en milésimas) y orden de aplicación; el alcance debe resolverse por empleado o por categoría sin aplicar el catálogo automáticamente. La línea pagada congela concepto, valor, etapa, base, forma, orden e importe. Para presentismo se requiere además la configuración por categoría y vigencia (fijo o porcentaje sobre salario básico/bruto) y una propuesta/decisión por línea de borrador con regla e importe calculados, faltas computadas, estado `PENDIENTE`/`APLICADO`/`DESCARTADO`, y actor, fecha y motivo de la decisión; la pendiente bloquea el envío. Los nombres físicos de tablas y columnas se fijan en la migración de su ticket sin alterar estas decisiones (RN-LIQ-33 a RN-LIQ-41).

**Físico M4.1 (TK-26):** `tipo_concepto` se amplía con `BONIFICACION` y `DESCUENTO` (el porqué está en docs/02, sección M4.1: la taxonomía suma/resta ya existía en `tipo_detalle` y el concepto configurable necesita expresar su sentido). `conceptos` suma `alcance` (`EMPLEADO` o `CATEGORIA`, sin efecto para `APORTE`/`CONTRIBUCION`, que conservan su semántica). `conceptos_valores` suma `etapa`, `base`, `forma`, `monto_centavos` y `orden_aplicacion` (nulos para los aportes y contribuciones existentes; obligatorios con valor para bonificaciones y descuentos). Nueva tabla `conceptos_asignaciones` (`concepto_id`, `empleado_id` nulo, `categoria_id` nulo, exactamente uno de los dos, vigencia sin solapamientos por empleado y por categoría). `lineas_conceptos` suma el congelado de la regla usada: `etapa`, `regla_base`, `forma` y `vigencia_usada` (nulos para ajustes manuales y para aportes y contribuciones, que conservan su par `base`/`tasa`).

**Físico M4.2 (TK-27):** nueva tabla `presentismos` (`categoria_id`, `forma` `FIJO`/`PORCENTAJE`, `base` `SALARIO_BASICO`/`BRUTO_SIN_FALTAS`, `tasa` o `monto_centavos` según la forma, vigencia día 1 sin solapes), una configuración vigente por categoría. Nueva tabla `presentismo_propuestas` una por planilla y empleado (`forma`, `base`, `tasa`, `monto_centavos`, `vigencia_usada` congelados con la regla; `faltas_injustificadas`, `faltas_justificadas`, `dias_programados`, `dias_trabajados`; `importe_centavos` calculado; `estado` `PENDIENTE`/`APLICADO`/`DESCARTADO`; `avisado` cuando el recálculo devolvió la decisión a pendiente; `decidido_por`, `decidido_en` y `motivo` de la decisión). El envío a Finanzas se rechaza con `LIQ-PRESENTISMO-PENDIENTE` si queda alguna propuesta pendiente. El presentismo aplicado entra en la etapa bruto de la línea (antes de aportes y contribuciones) como una bonificación fija con el importe propuesto, y figura en totales, exportación y recibo.

**Físico TK-67 (configuración):** `presentismos` suma `efecto` (`PERDIDA_TOTAL`/`PRORRATEO`), `prorrateo_por` (`DIAS`/`HORAS`) y `criterio` (`ANTERIOR`/`CONFIRMADO`), con valores por defecto que conservan el comportamiento anterior (`PERDIDA_TOTAL`/`DIAS`/`ANTERIOR`) para las vigencias ya guardadas. `presentismo_propuestas` suma la regla congelada del cálculo (`efecto`, `prorrateo_por`, `criterio`), el desglose por estado (`faltas_pendientes`), los minutos del prorrateo por horas (`minutos_programados`, `minutos_trabajados`, `incidencias_minutos`) y los importes de la decisión (`importe_lleno_centavos`, `importe_aplicado_centavos`: el premio íntegro cuando se rechaza la reducción). Nueva tabla de incidencias por empleado y fecha (`tipo` `TARDANZA`/`SALIDA_ANTICIPADA`, `minutos` > 0, `estado` `CONFIRMADA`/`PENDIENTE`): solo las **confirmadas** restan en el prorrateo por horas del presentismo. Nueva tabla `categoria_horas_extra` (`categoria_id`, `alcance` `DIARIO`/`MENSUAL`, `umbral_minutos` con rango según el alcance —0 a 1440 diario, 0 a 44640 mensual—, `divisor_horas` nulo o > 0, vigencia desde–hasta sin solapamientos con una sola vigente abierta por categoría, `motivo`); el divisor solo se carga en categorías de modalidad mensual y `private.hora_extra_categoria_vigente(categoria, fecha)` resuelve la vigente.

**Horas extra en la planilla (TK-67):** `private.datos_horas_extra_generacion` entrega la configuración vigente y los insumos de horas del período. La generación guarda una bonificación fija de etapa `BRUTO` en `lineas_conceptos` por tipo de recargo con importe positivo, bajo códigos `__HORAS_EXTRA_<TIPO>__`. La descripción y el importe quedan congelados al pagar. El cálculo aplica RN-LIQ-42 a RN-LIQ-46 y se rehace desde los insumos al recalcular el borrador, sin acumular el importe anterior ni pagar dos veces los minutos ya remunerados.

**Franja nocturna por categoría (TK-68):** `categoria_franja_nocturna` guarda la categoría, los límites de la franja en minutos del día, la vigencia desde–hasta y el motivo. La base exige cobertura de 21:00–06:00, excluye solapamientos y admite una sola vigencia abierta por categoría. Al abrir una vigencia se cierra la anterior el día previo. Si no existe una vigencia para la fecha consultada, rige la franja legal.

**Calendario y confirmaciones (TK-68, extendido TK-103):** `calendario_empresa` distingue feriado nacional y día no laborable y hace única la fecha por empresa; desde TK-103 suma `paga_si_no_trabaja boolean not null default false` con el check `calendario_empresa_paga_solo_no_laborable` (la marca solo vale en un día no laborable, RN-LIQ-54), que deciden UC-75 y las funciones MCP del calendario (`guardar_dia_calendario_mcp`, `corregir_dia_calendario_mcp`, recreadas con la marca; `eliminar_dia_calendario_mcp` la devuelve en su snapshot). `feriado_confirmaciones` vincula un legajo activo con un feriado nacional **o con un día no laborable** (TK-103) y registra autor, fecha y motivo; `feriado_confirmacion_tramos` conserva los límites en minutos de los tramos confirmados. La corrección reemplaza los tramos en la misma transacción y queda auditada. Las tablas tienen RLS; las operaciones de gestión se exponen a través de funciones que verifican `feriados:administrar` y empresa activa. `private.importar_dias_calendario(jsonb)` (UC-102) inserta los días seleccionados con `ON CONFLICT (empresa_id, fecha) DO NOTHING` en una sola transacción y devuelve cuántos entraron.

**Pago de días especiales (TK-103):** nueva tabla `porcentajes_dias_especiales` (`id bigint identity`, `empresa_id`, `caso dia_especial_caso`, `tasa_milesimas integer` con check 0..200000 —100 % = 100000—, `vigente_desde`, `vigente_hasta`, `motivo`), espejo de `recargos_horas`: índice único parcial de una sola vigente abierta por empresa y caso, índice por empresa/caso/desde, RLS sin acceso directo y trigger de auditoría. `private.guardar_porcentaje_dia_especial(empresa, caso, milesimas, desde, motivo)` exige `conceptos:administrar`, bloquea la vigente, la cierra el día previo si el nuevo inicio es posterior y abre la nueva (`FER-PAGO-VIGENCIA-SOLAPADA` ante solapes); `private.porcentajes_dias_especiales(empresa)` lista el historial solo a quien administra conceptos. El trigger `inicializar_porcentajes_dias_especiales` siembra los cuatro casos (100 % / 100 % / 0 % / 100 %, desde 2020-01-01, a validar por el contador) al crear cada empresa, y la migración hace lo mismo para las existentes sin pisar lo cargado.

**Días especiales en la planilla (TK-103):** `private.datos_dias_especiales_generacion(periodo)` (espejo de `datos_horas_extra_generacion`) entrega por empleado activo los días del calendario de la empresa del período dentro de su actividad —con `pagaSiNoTrabaja` y la confirmación (`null` sin confirmar; `tramos` trabajado)— más modalidad, precio y divisor de horas extra vigentes al primer día de actividad, y todos los porcentajes de la empresa; solo para `planilla:generar`. La generación guarda una bonificación fija de etapa `BRUTO` en `lineas_conceptos` por rubro (caso y porcentaje aplicado) con importe positivo, bajo códigos `__<CASO>__` (con sufijo de milésimas si el mismo caso pagó con dos porcentajes), orden 32750+i —antes de las horas extra (32760) y del presentismo (32767)—, con caso, horas, valor hora base, porcentaje e importe en la descripción y la vigencia del porcentaje en `vigencia_usada`. Se rehace desde los insumos al recalcular el borrador, sin duplicar; la pagada lo conserva (RN-LIQ-21/25). Los minutos confirmados por UC-76 quedan fuera del trabajo efectivo de las horas extra en la misma generación (RN-LIQ-54).

### `planillas`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `periodo_id` | `bigint` | No | | Único (RN-LIQ-01). FK a `periodos_liquidacion`, `on delete restrict` |
| `estado` | `estado_planilla` | No | `BORRADOR` | |
| `generado_por` | `uuid` | Sí | | FK a `usuarios` |
| `generado_en` | `timestamptz` | Sí | | |
| `enviado_por` | `uuid` | Sí | | FK a `usuarios` |
| `enviado_en` | `timestamptz` | Sí | | Queda como historia si después se devuelve |
| `motivo_devolucion` | `text` | Sí | | |
| `pagada_en` | `date` | Sí | | Fecha de pago que confirma Finanzas |
| `observaciones` | `text` | Sí | | |
| `total_remuneracion_bruta` | `numeric(12,2)` | No | `0` | |
| `total_descuento_faltas` | `numeric(12,2)` | No | `0` | |
| `total_aportes` | `numeric(12,2)` | No | `0` | |
| `total_contribuciones` | `numeric(12,2)` | No | `0` | |
| `total_ajustes` | `numeric(12,2)` | No | `0` | |
| `total_neto_relacion_dependencia` | `numeric(12,2)` | No | `0` | |
| `total_monotributo` | `numeric(12,2)` | No | `0` | |
| `total_neto_pagar` | `numeric(12,2)` | No | `0` | |
| `total_costo_laboral` | `numeric(12,2)` | No | `0` | |

Restricciones:

- `check ((estado = 'PAGADA') = (pagada_en is not null))`.
- Trigger de transiciones válidas: `BORRADOR → ENVIADA_A_FINANZAS`, `ENVIADA_A_FINANZAS → BORRADOR`, `ENVIADA_A_FINANZAS → PAGADA`.
- Trigger `proteger_planilla_pagada`: una planilla `PAGADA` no se modifica más (RN-LIQ-25).

### `lineas_planilla`

Cada fila congela los datos con que se liquidó a un empleado. Se escribe solo al generar o regenerar la planilla.

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `planilla_id` | `bigint` | No | | FK a `planillas`, `on delete cascade` |
| `empleado_id` | `bigint` | No | | FK a `empleados`, `on delete restrict` |
| `legajo` | `text` | No | | Congelado |
| `nombre_completo` | `text` | No | | Congelado |
| `cuit_cuil` | `text` | Sí | | Congelado |
| `unidad_negocio_id` | `bigint` | No | | FK a `unidades_negocio`, `on delete restrict` |
| `unidad_negocio_nombre` | `text` | No | | Congelado |
| `categoria_id` | `bigint` | Sí | | FK a `categorias`, `on delete restrict`; nulo si falta categoría en línea bloqueada |
| `categoria_nombre` | `text` | Sí | | Congelado; nulo si falta categoría en línea bloqueada |
| `modalidad` | `modalidad_categoria` | Sí | | Congelada; nula si falta categoría en línea bloqueada |
| `categoria_precio_id` | `bigint` | Sí | | FK a `categoria_precios`, `on delete restrict`; nulo si falta precio en línea bloqueada. **El vínculo con el historial de importes** |
| `importe_unitario` | `numeric(12,2)` | Sí | | Congelado; nulo si falta precio en línea bloqueada |
| `forma_pago_id` | `bigint` | No | | FK a `formas_pago`, `on delete restrict` |
| `forma_pago_elegida` | `boolean` | No | `false` | Indica que RRHH eligió la forma en la línea; al regenerar se conserva la elección explícita. |
| `cbu`, `alias_bancario` | `text` | Sí | | Datos congelados para la lista de pago de Finanzas. |
| `porcentaje_rd` | `numeric(5,2)` | No | | Congelado |
| `porcentaje_mt` | `numeric(5,2)` | No | | Congelado |
| `dias_periodo` | `smallint` | No | | Días calendario del mes |
| `dias_con_actividad` | `smallint` | No | | Días del período dentro del ingreso y el egreso |
| `dias_falta` | `smallint` | No | `0` | Días de faltas que descuentan |
| `horas` | `numeric(8,2)` | Sí | | Solo en la modalidad horaria |
| `remuneracion_bruta` | `numeric(12,2)` | Sí | | RN-LIQ-09, RN-LIQ-10; nulo si no se puede calcular |
| `descuento_faltas` | `numeric(12,2)` | Sí | | RN-LIQ-11; nulo si no se puede calcular |
| `base_calculo` | `numeric(12,2)` | Sí | | RN-LIQ-12; nulo si no se puede calcular |
| `base_relacion_dependencia` | `numeric(12,2)` | Sí | | RN-LIQ-13; nulo si no se puede calcular |
| `base_monotributo` | `numeric(12,2)` | Sí | | RN-LIQ-13; nulo si no se puede calcular |
| `total_aportes` | `numeric(12,2)` | Sí | | Nulo si no se puede calcular |
| `total_contribuciones` | `numeric(12,2)` | Sí | | Nulo si no se puede calcular |
| `total_ajustes` | `numeric(12,2)` | No | `0` | Puede ser negativo |
| `neto_relacion_dependencia` | `numeric(12,2)` | Sí | | RN-LIQ-16; nulo si no se puede calcular |
| `monto_monotributo` | `numeric(12,2)` | Sí | | Nulo si no se puede calcular |
| `neto_pagar` | `numeric(12,2)` | Sí | | Nulo si no se puede calcular |
| `costo_laboral` | `numeric(12,2)` | Sí | | RN-LIQ-17; nulo si no se puede calcular |
| `estado` | `estado_linea` | No | `OK` | |
| `alertas` | `jsonb` | No | `[]` | Lista de `{codigo, mensaje}` |

Restricciones e índices:

- Único (`planilla_id`, `empleado_id`).
- Solo una línea `BLOQUEADA` puede tener datos de categoría o precio faltantes; las demás requieren los cinco campos completos (ADR 0009).
- Los importes calculados no disponibles solo pueden ser nulos en líneas `BLOQUEADA`; las líneas sin bloqueo requieren todos esos importes (ADR 0009).
- `check (porcentaje_rd + porcentaje_mt = 100)`.
- Trigger `proteger_lineas`: no se insertan, modifican ni borran líneas de una planilla que no está en `BORRADOR`.
- Índices: (`empleado_id`), (`unidad_negocio_id`), (`categoria_id`) y (`categoria_precio_id`). Estos dos últimos son los que usan los indicadores y el vínculo con el historial.

### `lineas_conceptos`

El desglose de cada línea. Los detalles calculados apuntan al concepto y al valor usados. Los manuales tienen el concepto nulo.

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `linea_planilla_id` | `bigint` | No | | FK a `lineas_planilla`, `on delete cascade` |
| `concepto_id` | `bigint` | Sí | | FK a `conceptos`, `on delete restrict` |
| `concepto_valor_id` | `bigint` | Sí | | FK a `conceptos_valores`, `on delete restrict` |
| `tipo` | `tipo_detalle` | No | | |
| `descripcion` | `text` | No | | |
| `base` | `numeric(12,2)` | Sí | | Solo en los calculados |
| `tasa` | `numeric(6,3)` | Sí | | Solo en los calculados |
| `importe` | `numeric(12,2)` | No | | Siempre positivo. El tipo dice si suma o resta |
| `orden` | `smallint` | No | `0` | |

Restricciones:

- `check (importe > 0)`.
- `check ((tipo in ('BONIFICACION', 'DESCUENTO')) = (concepto_id is null))`.
- `check ((tipo in ('APORTE', 'CONTRIBUCION')) = (base is not null and tasa is not null))`.
- Trigger `proteger_lineas`, igual que en las líneas.

## 7 bis. Entregas, equipos y depósitos (TK-19)

Contexto separado de los datos personales, vinculado por `empleado_id`. Las existencias se derivan del libro de movimientos y se materializan en `existencias` para bloquear saldos concurrentes; nunca se editan a mano.

### `depositos`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `bigint identity` | PK |
| `empresa_id` | `bigint` | FK a `empresas` |
| `codigo` | `text` | Único por empresa |
| `nombre` | `text` | |
| `activo` | `boolean` | default `true`; se inactiva, no se borra con historia (RN-EQU-03) |

### `articulos` y `articulo_variantes`

`articulos`: `id`, `empresa_id`, `codigo` (único por empresa), `nombre`, `unidad_medida` (`UNIDADES`|`PARES`), `seguimiento` (`CANTIDAD`|`UNIDAD`), `requiere_devolucion` (boolean), `renovacion_meses` (entero positivo o nulo), `activo`.
`articulo_variantes`: `id`, `articulo_id` (FK, cascade), `codigo` (talle/número) único por artículo, `activo`. Sin variantes, el artículo se mueve con variante nula.

### `existencias` y `stock_movimientos`

`existencias`: PK (`deposito_id`, `articulo_id`, `variante_id`) con `NULLS NOT DISTINCT`, `cantidad` ≥ 0. Solo para artículos por cantidad; los equipos unitarios se cuentan por su estado y ubicación.
`stock_movimientos`: `id`, `deposito_id`, `articulo_id`, `variante_id`, `tipo` (`INGRESO`, `AJUSTE`, `TRASLADO_SALIDA`, `TRASLADO_ENTRADA`, `ENTREGA`, `DEVOLUCION`), `cantidad_delta` (distinto de cero), `fecha`, `motivo`, `referencia`, `entrega_linea_id`, `grupo_traslado` (uuid que vincula salida y entrada, RN-EQU-12). FKs `restrict`.

### `equipos`

`id`, `articulo_id`, `deposito_id` (ubicación actual), `codigo_interno` único por empresa, `marca`, `modelo`, `serie`, `imei`, `patente`, `chasis` (todos anulables; únicos parciales donde no son nulos), `estado` (`DISPONIBLE`, `ASIGNADO`, `NO_APTO`, `BAJA`), `activo`. RN-EQU-04.

### `entregas` y `entrega_lineas`

`entregas`: `id`, `empleado_id` (FK, restrict), `fecha`, `observacion`, `clave_idempotencia` (única por empleado; RN-EQU-02), `constancia_documento_id` (FK a `empleado_documentos`, anulable: respaldo SRT 299/2011).
`entrega_lineas`: `id`, `entrega_id`, `articulo_id`, `variante_id`, `deposito_id`, `equipo_id` (anulable, solo seguimiento unitario), `cantidad` > 0, `tipo` (`INICIAL`, `RENOVACION_PROGRAMADA`, `REEMPLAZO_ANTICIPADO`), `motivo` (obligatorio en reemplazo anticipado), `reinicia_plazo`, y la copia aplicada: `articulo_nombre`, `unidad_medida`, `seguimiento`, `requiere_devolucion`, `renovacion_meses`, `proxima_renovacion_anterior`, `proxima_renovacion_resultante` (RN-EQU-03, RN-EQU-08, RN-EQU-09).

### `devoluciones`

`id`, `entrega_linea_id` (FK, restrict), `fecha`, `cantidad` > 0, `estado` (`APTA`, `DANADA`, `PERDIDA_ROBO`), `deposito_id` (obligatorio si es apta), `motivo`. El pendiente es lo entregado menos lo devuelto en cualquier estado; solo la apta reingresa stock o libera el equipo (RN-EQU-05, RN-EQU-06).

Escritura por funciones `private` (segunda barrera de permisos y alcance): `administrar_deposito`, `guardar_articulo`, `registrar_equipo`, `desactivar_*`, `mover_stock`, `registrar_entrega` (bloquea saldos `FOR UPDATE`, descuenta y audita en una transacción), `registrar_devolucion`. Los saldos se bloquean con `SELECT ... FOR UPDATE` previos pasajes en orden estable para evitar interbloqueos. Lectura con `equipos:leer` y alcance por legajo (`private.puede_leer_empleado` acotado además por `equipos:leer`): un jefe solo sus unidades, un empleado solo su legajo; Finanzas no lee. Triggers `private.fn_auditar()` en todas las tablas (RN-EQU-11).

## 8. Auditoría

### `auditoria_eventos`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `usuario_id` | `uuid` | Sí | | Sin foránea, para conservar la historia |
| `accion` | `text` | No | | Por ejemplo `categoria_precios.insert` |
| `entidad` | `text` | No | | Tabla |
| `entidad_id` | `bigint` | Sí | | |
| `datos_anteriores` | `jsonb` | Sí | | Nulo en un alta |
| `datos_nuevos` | `jsonb` | No | | |
| `creado_en` | `timestamptz` | No | `now()` | |

Índices: (`entidad`, `entidad_id`) y (`usuario_id`, `creado_en`). La aplicación no lee ni escribe la tabla: la inserta `private.fn_auditar()`, que corre como dueño. Directo sobre la tabla, `rrhh_app` no tiene ningún privilegio.

### `logs_aplicacion`

| Columna | Tipo | Nulo | Por defecto | Notas |
|---|---|---|---|---|
| `id` | `bigint identity` | No | | PK |
| `creado_en` | `timestamptz` | No | `now()` | |
| `nivel` | `text` | No | | `debug`, `info`, `warn` o `error` (check) |
| `operacion` | `text` | No | | Caso de uso / acción o ruta (`contexto.metodo`) |
| `request_id` | `text` | Sí | | `x-request-id` de la petición |
| `codigo` | `text` | Sí | | Código de dominio, código SQL o nombre del error |
| `contexto` | `jsonb` | No | `'{}'` | Línea JSON sin el `error`: ruta, actor resumido, entrada redactada y contexto extra |
| `detalle` | `jsonb` | No | `'{}'` | Error serializado (stack y cadena de `cause` acotadas) |

Índices: (`creado_en`) y (`request_id`), este último parcial. Es el destino opcional `LOG_DESTINO=base` del log técnico de errores (TK-32, ADR 0014), no la auditoría de negocio: guarda el JSON ya redactado. Escritura por una conexión separada fuera de la transacción de negocio, con INSERT solo para `rrhh_app` (GRANT de tabla y USAGE de secuencia) y una única política `logs_aplicacion_insert`. Sin SELECT/UPDATE/DELETE para `rrhh_app` ni políticas de lectura: la consulta es de diagnóstico del dueño, fuera de la aplicación.

## 9. Triggers y funciones

| Nombre | En qué tablas | Qué hace |
|---|---|---|
| `fn_actualizado_en` | Todas con `actualizado_en` | Pone `now()` en cada actualización |
| `private.proteger_historial_categoria` | `categoria_precios` | Impide modificar o borrar precios cerrados. Para cerrar un precio, solo se puede asignar `vigente_hasta` |
| `fn_proteger_historial` (previsto) | `conceptos_valores`, `empleado_unidad_negocio`, `empleado_categorias` | Solo permite pasar `vigente_hasta` de nulo a una fecha |
| `fn_proteger_planilla` | `planillas` | Lanza error si se quiere modificar una planilla `PAGADA`. Valida las transiciones de estado |
| `fn_proteger_lineas` | `lineas_planilla`, `lineas_conceptos` | Lanza error si la planilla padre no está en `BORRADOR` |
| `fn_transicion_valida` | `faltas`, `sanciones`, `solicitudes_vacaciones` | Lanza error ante un cambio de estado que no está en el diagrama |
| `private.fn_auditar` | Las tablas de RN-AUD-02 | Inserta una fila en `auditoria_eventos` con el estado anterior y el nuevo |

Todos son `SECURITY INVOKER`, salvo `private.fn_auditar`, que es `SECURITY DEFINER` para poder insertar en la auditoría sin darle ese privilegio a la aplicación.

## 10. Roles y privilegios

| Rol | Para qué | Privilegios |
|---|---|---|
| `postgres` (dueño) | Migraciones y seeds, desde la CLI de Supabase | Todos. **Nunca lo usa la aplicación** |
| `rrhh_app` | La aplicación, en cada transacción | Solo lo que lista la sección 11. No es dueño de nada, no es superusuario y no tiene `BYPASSRLS` |
| `anon`, `authenticated` | La Data API | Ninguno sobre estas tablas. La Data API no se usa en esta versión |

```sql
create role rrhh_app login password '<secreto>';

grant usage on schema public to rrhh_app;
grant usage on schema private to rrhh_app;

-- Lectura y escritura según la matriz de la sección 11
grant select, insert, update on public.empleados to rrhh_app;

-- Borrado solo donde la regla lo permite
-- El borrado de adjuntos del legajo y de faltas se ejecuta mediante funciones privadas (UC-79).
grant delete on public.faltas, public.categoria_precios, public.conceptos_valores to rrhh_app;
grant delete on public.lineas_planilla, public.lineas_conceptos, public.usuario_unidad_negocio, public.perfil_permisos to rrhh_app;

-- Auditoría: solo la inserta el trigger; la aplicación no tiene acceso directo
revoke all on public.auditoria_eventos from rrhh_app;

-- La Data API no se usa
revoke all on all tables in schema public from anon, authenticated;
```

El password del rol va en `DATABASE_URL`, nunca en el repositorio.

## 11. RLS

### 11.1 Cómo sabe la base quién consulta

La aplicación fija el usuario al empezar cada transacción: `set_config('app.usuario_id', '<uuid>', true)`. Las políticas leen exclusivamente ese valor; no usan `auth.uid()` como respaldo, porque la conexión directa no lleva el JWT de Supabase.

**Implementado para organización e identidad:** la política de lectura de organización exige usuario y perfil activos mediante `private.usuario_activo()`; sin contexto niega acceso. Para armar la sesión, `private.contexto_usuario()` es `security definer`, devuelve solo la fila del usuario fijado con su perfil, permisos y unidades, y es la única vía de `rrhh_app` para leer identidad. Esa variable puede fijarla cualquier conexión SQL del rol y no verifica una sesión: el servidor la deriva de Supabase Auth antes de establecer el contexto. El rol se define sin inicio de sesión; las pruebas de integración lo habilitan temporalmente y lo revierten. El SQL que sigue es el diseño propuesto para las tablas restantes, no políticas ya implementadas.

**TK-39:** la aplicación fija además `app.empresa_id` en cada transacción. `private.contexto_usuario()` resuelve la membresía de esa empresa (perfil, permisos y unidades de la membresía; sin `app.empresa_id`, la única membresía activa si hay exactamente una) y devuelve también `empresa_id`, `es_super_admin` y `membresia_activa`. `private.empresa_activa_id()` es la única fuente del predicado de empresa en políticas (`empresa_id = (select private.empresa_activa_id())`), y `private.puede_leer_empleado()` exige además `empleados.empresa_id = empresa_activa_id()`. Sin empresa activa resuelta no hay permisos de empresa: las políticas y funciones `private.*` niegan. Las funciones de plataforma (`private.registrar_empresa_de_plataforma`, `private.estadisticas_plataforma`, …) exigen `es_super_admin` y no dependen de `app.empresa_id`.

**UC-02:** Supabase Auth emite la invitación. `private.registrar_invitacion()` vuelve a verificar el permiso y los perfiles que puede asignar el operador, vincula la invitación por UUID y correo, e inserta el usuario y sus unidades en una transacción. `rrhh_app` ejecuta la función sin obtener acceso directo de escritura a las tablas de identidad. El perfil nunca sale de metadatos de Auth. Ante un rechazo confirmado del registro se revierte la invitación en Auth; ante un resultado de transacción incierto se conserva el usuario de Auth para evitar borrar un registro confirmado por la clave foránea en cascada.

El listado de administración se obtiene con `private.listar_usuarios()`. La función exige un usuario y perfil activos, `usuarios:administrar` y perfil ADMIN o RRHH. Devuelve datos de gestión y el último inicio de sesión sin otorgar acceso directo a las tablas de identidad.

**UC-03:** `private.alcance_para_editar()` carga las unidades asignadas para el formulario de ADMIN. `private.modificar_perfil_y_alcance()` exige ADMIN activo con `usuarios:administrar`, bloquea la fila del usuario al actualizar su perfil y reemplaza sus unidades en la misma transacción. Si una unidad no existe, se revierte todo el cambio. Un jefe de unidad debe conservar al menos una asignación.

**UC-04:** `private.cambiar_estado_usuario()` exige ADMIN activo con `usuarios:administrar` y cambia el estado sin eliminar registros ni asignaciones. La cookie de Auth puede seguir siendo válida: el contexto de autorización y RLS vuelven a comprobar `usuarios.activo`. Al reactivar al usuario, una sesión de Auth que siga vigente puede volver a usarse.

**UC-59/UC-60 (TK-41):** el restablecimiento no escribe en PostgreSQL: Supabase Auth emite el enlace (`resetPasswordForEmail` en UC-59, `generateLink` tipo `recovery` en UC-60) y el paso final `/auth/aceptar?type=recovery` lo consume con `verifyOtp` y fija la contraseña con `updateUser`. Para UC-60, `private.correo_para_recuperacion(uuid)` es la única vía para conocer el correo del objetivo: exige operador activo con perfil ADMIN o RRHH y `usuarios:administrar`, y que el objetivo sea miembro de `private.empresa_activa_id()` en cualquier estado o actividad (RN-AUT-15); devuelve `NULL` en otro caso. `rrhh_app` ejecuta la función sin acceso directo a las tablas de identidad, y el correo nunca llega desde el formulario. La plantilla de correo es `supabase/templates/recovery.html` (enlace con `token_hash` y `type=recovery`).

**UC-61 a UC-64 (TK-43, ADR 0016):** el super admin administra usuarios y membresías de todas las empresas sin abrirle datos de negocio. Todas las funciones nuevas son `SECURITY DEFINER` con `search_path = ''`, exigen `private.es_super_admin()`, no dependen de `app.empresa_id` y se otorgan solo a `rrhh_app`. `private.listar_usuarios_plataforma(empresa bigint DEFAULT NULL)` devuelve una fila por usuario y empresa (id, nombre, correo, empresa, perfil, unidades, activo, estado de la membresía y último acceso; `NULL` lista todas las empresas). `private.listar_unidades_empresa(empresa bigint)` lista las unidades de una empresa para el formulario. `private.cambiar_estado_membresia(empresa, objetivo, activo)` activa o desactiva solo esa membresía. `private.modificar_perfil_y_alcance_plataforma(empresa, objetivo, perfil, unidades)` valida que las unidades sean de esa empresa (`AUT-FUERA-DE-ALCANCE`) y que `JEFE_UNIDAD` lleve al menos una (`USR-JEFE-SIN-UNIDAD`), y reemplaza perfil y unidades en la misma transacción. `private.editar_nombre_usuario(objetivo, nombres, apellido)` actualiza la identidad global (nunca el correo). `private.correo_para_recuperacion_plataforma(objetivo)` resuelve el correo para UC-64 y devuelve `NULL` si el objetivo es super admin o no tiene membresías. Cancelar una invitación pendiente reutiliza `private.cancelar_membresia_pendiente(empresa, objetivo)`, que ya aceptaba al super admin. Ninguna de estas funciones opera sobre otra cuenta de super admin: el objetivo super admin se rechaza con `AUT-SIN-PERMISO` (o `NULL` en el correo).

**UC-65 a UC-72 (TK-56, ADR 0019):** el doble factor es el TOTP nativo de Supabase Auth (`auth.mfa_factors` guarda el factor verificado; no se duplica ese estado). Como la conexión de la aplicación no lleva el JWT, RLS no puede leer el claim `aal`: el servidor lo lee con `getClaims()` y lo combina con `private.estado_doble_factor(sesion uuid)`, que devuelve si el usuario actual tiene un factor verificado y si esa `session_id` figura en `private.sesiones_2fa` (RN-AUT-22). Las tablas `private.codigos_respaldo`, `private.dispositivos_confiables` y `private.sesiones_2fa` tienen RLS activa sin políticas y ningún `GRANT` a `rrhh_app`: se llega solo por funciones `security definer` con `search_path = ''`, otorgadas solo a `rrhh_app`, que resuelven al dueño desde `private.usuario_actual()`. `private.reemplazar_codigos_respaldo(text[])` exige los 10 hashes y reemplaza a los anteriores (RN-AUT-18); `private.consumir_codigo_respaldo(hash, sesion)` marca el código usado y registra la sesión en la misma transacción, una sola vez; `private.registrar_dispositivo(hash_token, nombre)` fija el vencimiento a 30 días, `private.validar_dispositivo(hash_token)` exige vigencia y dueño y fija `ultimo_uso`, `private.listar_dispositivos()` y `private.revocar_dispositivo(id)` solo ven lo propio (RN-AUT-19); `private.registrar_sesion_verificada(sesion, motivo)` registra la sesión tras validar un dispositivo. `private.revocar_mis_datos_doble_factor()` atiende lo propio al desactivar (UC-70) y `private.revocar_dispositivos_y_sesiones()` atiende el cambio de contraseña por recuperación, que revoca dispositivos y sesiones verificadas conservando los códigos de respaldo (RN-AUT-21); `private.revocar_datos_doble_factor(objetivo)` exige el alcance de UC-71 (operador ADMIN o RRHH activo con `usuarios:administrar` y objetivo miembro de la empresa activa) o el de UC-72 (`private.es_super_admin()`, objetivo no super admin y con membresías), revoca códigos, dispositivos y sesiones verificadas del objetivo y deja una fila en `public.auditoria_eventos`. El paso final de la recuperación con factor activo fija la contraseña con la API de administración tras consumir el enlace, porque el proveedor exige el nivel alto para `updateUser` de la sesión de recuperación; sin factor activo sigue el cambio con la sesión del enlace. `private.listar_usuarios()` y `private.listar_usuarios_plataforma(bigint)` devuelven además `doble_factor_activo`, calculado desde `auth.mfa_factors`, para el indicador de los listados de usuarios.

**UC-05 (alta):** `rrhh_app` puede insertar únicamente `empresa_id`, `codigo` y `nombre`, y la política de alta exige `organizacion:administrar` con usuario y perfil activos. El índice único `(empresa_id, codigo)` decide incluso entre altas simultáneas; el conflicto se informa como `ORG-CODIGO-DUPLICADO`.

**UC-05 (edición):** la política de actualización exige `organizacion:administrar`, usuario y perfil activos y alcance sobre la unidad. `rrhh_app` puede actualizar `nombre` y `actualizado_en`; no puede actualizar `codigo`.

**UC-05 (desactivación):** la misma política protege la actualización de `activa`. El rol de aplicación no tiene permiso de borrado; la unidad conserva su identidad y código. `private.proteger_unidad_con_empleados()` rechaza la transición a inactiva si hay una asignación vigente a la fecha de negocio, con `ORG-UNIDAD-CON-EMPLEADOS` (RN-ORG-03). El alta de legajos bloquea la misma fila al validar la unidad activa.

```sql
create schema if not exists private;

create or replace function private.usuario_actual()
returns uuid language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('app.usuario_id', true), '')::uuid,
    auth.uid()
  );
$$;

create or replace function private.es_perfil(perfiles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.usuarios u
    join public.perfiles p on p.id = u.perfil_id
    where u.id = private.usuario_actual() and u.activo
      and p.codigo = any(perfiles)
  );
$$;

create or replace function private.tiene_permiso(codigo text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.usuarios u
    join public.perfil_permisos pp on pp.perfil_id = u.perfil_id
    join public.permisos pm on pm.id = pp.permiso_id
    where u.id = private.usuario_actual() and u.activo and pm.codigo = codigo
  );
$$;

create or replace function private.unidades_de_acceso()
returns setof bigint language sql stable security definer set search_path = '' as $$
  select unidad_negocio_id from public.usuario_unidad_negocio
  where usuario_id = private.usuario_actual();
$$;

create or replace function private.empleado_propio()
returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.empleados where usuario_id = private.usuario_actual();
$$;

-- Unidad de negocio del empleado en una fecha
create or replace function private.unidad_del_empleado_en(emp bigint, fecha date)
returns bigint language sql stable security definer set search_path = '' as $$
  select e.unidad_negocio_id
  from public.empleado_unidad_negocio e
  where e.empleado_id = emp
    and fecha >= e.vigente_desde
    and (e.vigente_hasta is null or fecha <= e.vigente_hasta);
$$;

-- El empleado está dentro del alcance del usuario: perfil de toda la empresa,
-- jefe de la unidad del empleado en esa fecha, o el propio empleado vinculado
create or replace function private.en_alcance(emp bigint, fecha date)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    (select private.es_perfil(array['ADMIN', 'RRHH', 'FINANZAS']))
    or (select private.empleado_propio()) = emp
    or (select private.unidad_del_empleado_en(emp, fecha))
         = any (select private.unidades_de_acceso());
$$;

revoke execute on all functions in schema private from PUBLIC, anon, authenticated, service_role;
grant execute on all functions in schema private to rrhh_app;
```

Por qué son así:

- Son `security definer` porque leen `usuarios` y `perfiles`, que también tienen RLS. Sin eso, la política de `usuarios` se llamaría a sí misma. El skill de Supabase pide para este caso: esquema no expuesto, el identificador del usuario dentro del cuerpo de la función y `EXECUTE` revocado a los roles públicos.
- En las políticas se llaman dentro de un `(select ...)`, para que se evalúen una vez por consulta y no una vez por fila.
- `en_alcance` **no** se deriva de los permisos del perfil. El perfil `EMPLEADO` también tiene `personal:leer`, así que deducir el alcance del permiso le dejaría ver todos los legajos. Alcance y permiso se verifican por separado.

Toda política de lectura sigue un único patrón: el permiso de la tabla **y** el alcance del recurso.

```sql
using (
  (select private.tiene_permiso('<permiso de lectura de la tabla>'))
  and (select private.en_alcance(empleado_id, <fecha del hecho>))
)
```

### 11.2 Matriz de políticas

Referencias: **A** = `ADMIN`, **R** = `RRHH`, **F** = `FINANZAS`, **J** = `JEFE_UNIDAD` (solo sus unidades), **P** = el propio empleado, **T** = todos los usuarios activos.

| Tabla | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
|---|---|---|---|---|
| `empresas` | Solo la activa (T de esa empresa) | Plataforma | A de la activa | — |
| `unidades_negocio` | T | A | A | — |
| `perfiles`, `permisos` | T | — | — | — |
| `perfil_permisos` | A, R | A | A | A |
| `usuarios` | Sin lectura directa (solo funciones `private.*`) | vía `private.registrar_invitacion()` | — | — |
| `empresa_usuarios` | Sin lectura directa (solo funciones `private.*`) | vía funciones `private.*` de identidad/plataforma | A de la activa | — |
| `usuario_unidad_negocio` | A, R, y J las suyas, solo de la empresa activa | A | A | A |
| `empleados` | A, R, F, J, P | R | R, y P solo sus datos de contacto | — |
| `empleado_unidad_negocio`, `empleado_categorias` | A, R, F, J, P | R | R | — |
| `empleado_horarios`, `empleado_horario_reglas`, `empleado_horario_excepciones`, `empleado_horario_tramos` | A, R, F, J, P | vía `private.guardar_horario_empleado()`, `private.excepcion_horario()` y `private.quitar_excepcion_horario()` | — | — |
| `empleado_documentos` | A, R; P solo no sensibles (vía función) | A, R (vía UC-14) | A, R (clasificación vía UC-78) | Sin acceso directo |
| `categorias` | A, R, F, J | R | R | — |
| `categoria_precios` | A, R, F | R | R | R |
| `tipos_falta` | A, R, J, P | R | R | — |
| `faltas` | A, R, J, P | R, J | R, J y P según el estado | R, J |
| `falta_adjuntos` | A, R (vía función) | A, R, P (vía UC-18) | — | Sin acceso directo |
| `niveles_sancion` | A, R, J, P | R | R | — |
| `sanciones` | A, R, J, P | R, J | R | — |
| `escalas_antiguedad` | A, R, J | R | R | — |
| `vacaciones_saldos` | A, R, F, J, P | R | R | — |
| `solicitudes_vacaciones` | A, R, F, J, P | R, P | R, J, P | — |
| `conceptos`, `conceptos_valores` | A, R, F | R, F | R, F | R, F |
| `periodos_liquidacion` | A, R, F | R | — | — |
| `cargas_horarias` | A, R, J | vía `private.guardar_carga_horas()` | vía `private.guardar_carga_horas()` | — |
| `recargos_horas` | A, R, F | vía `private.guardar_recargo_horas()` | vía `private.guardar_recargo_horas()` | — |
| `horas_adicionales` | A, R, J | vía `private.guardar_horas_adicionales()` | — | — |
| `formas_pago` | T | R | R | — |
| `planillas` | A, R, F, y P las pagadas donde tiene líneas | R | R, F | — |
| `lineas_planilla` | A, R, F, y P las suyas de planillas pagadas | R | R | R |
| `lineas_conceptos` | A, R, F, y P las de sus líneas | R | R | R |
| `auditoria_eventos` | A | T, por trigger | — | — |
| `logs_aplicacion` | — (sin lectura en la app) | I, solo el logger de errores | — | — |

Las celdas R, F y J de escritura llevan además una condición de estado, que RLS sí puede expresar:

- `lineas_planilla` y `lineas_conceptos`: solo si la planilla padre está en `BORRADOR` (en `WITH CHECK`).
- `lineas_planilla`, lectura de P: solo si la planilla está `PAGADA`. Un empleado ve su recibo cuando se pagó, no el borrador.
- `planillas`, escritura de F: solo `ENVIADA_A_FINANZAS → BORRADOR` y `ENVIADA_A_FINANZAS → PAGADA`.
- `falta_adjuntos` tiene RLS activa y no concede acceso directo a `rrhh_app`. Las funciones de lectura (TK-72, RN-FAL-14, ADR 0024) autorizan solo a A y R de la empresa activa con `disciplina:leer`. La escritura por UC-18 conserva sus permisos: A/R en su empresa o el titular sobre su propia falta, con `faltas:justificar`.
- `private.certificado_falta_para_enlace` audita la solicitud autorizada antes de devolver la ruta al servidor para firmarla: en `auditoria_eventos`, acción `SOLICITAR_ACCESO`, entidad `falta_adjuntos`, identificador del adjunto, usuario, empresa y modo. No incluye nombre, ruta ni contenido y no acredita que Storage entregó el archivo.
- `empleado_documentos`: el listado y la descarga aplican la misma clasificación y el alcance por empresa y titular (RN-EMP-13). La descarga autorizada se audita como solicitud de acceso antes de firmar la URL.
- `private.bloqueos_conservacion_documentos` y `private.solicitudes_titulares_documentos`: RLS activa, sin `GRANT` directo a `rrhh_app` ni a la API. Solo las funciones privadas de UC-80/81, otorgadas a `rrhh_app`, acceden a ellas con la empresa exacta del actor; el titular no ve motivos ni solicitudes ajenas o de otra empresa.

RLS filtra filas, no columnas. "P solo sus datos de contacto" lo hace cumplir el caso de uso, que arma el `UPDATE` solo con esas columnas.

### 11.3 Ejemplos

```sql
alter table public.empleados enable row level security;

create policy empleados_select on public.empleados
  for select to rrhh_app
  using (
    (select private.tiene_permiso('personal:leer'))
    and (select private.en_alcance(id, current_date))
  );

create policy empleados_insert on public.empleados
  for insert to rrhh_app
  with check ((select private.es_perfil(array['ADMIN', 'RRHH'])));

create policy empleados_update on public.empleados
  for update to rrhh_app
  using (
    (select private.tiene_permiso('personal:leer'))
    and (select private.en_alcance(id, current_date))
  )
  with check ((select private.es_perfil(array['ADMIN', 'RRHH'])) or id = (select private.empleado_propio()));
```

```sql
alter table public.faltas enable row level security;

create policy faltas_select on public.faltas
  for select to rrhh_app
  using (
    (select private.tiene_permiso('disciplina:leer'))
    and (select private.en_alcance(empleado_id, fecha_desde))
  );

create policy faltas_insert on public.faltas
  for insert to rrhh_app
  with check (
    (select private.tiene_permiso('faltas:registrar'))
    and (select private.en_alcance(empleado_id, fecha_desde))
  );
```

```sql
alter table public.lineas_planilla enable row level security;

create policy lineas_select on public.lineas_planilla
  for select to rrhh_app
  using (
    (select private.es_perfil(array['ADMIN', 'RRHH', 'FINANZAS']))
    or (
      empleado_id = (select private.empleado_propio())
      and exists (select 1 from public.planillas p where p.id = planilla_id and p.estado = 'PAGADA')
    )
  );

create policy lineas_insert on public.lineas_planilla
  for insert to rrhh_app
  with check (
    (select private.es_perfil(array['ADMIN', 'RRHH']))
    and exists (select 1 from public.planillas p where p.id = planilla_id and p.estado = 'BORRADOR')
  );
```

Dos detalles de RLS que se respetan en todas las tablas: un `UPDATE` necesita también una política de `SELECT`, y toda política de `UPDATE` lleva `USING` y `WITH CHECK`.

## 12. Vistas de indicadores

Todas con `security_invoker = true`. Sin eso, una vista ignora RLS y un jefe vería los datos de toda la empresa.

La definición ejecutable y las políticas por permiso y unidad están en `supabase/migrations/20261209185000_vistas_indicadores.sql`. Los ejemplos muestran las agrupaciones; la migración también aplica el permiso al indicador y el alcance a la unidad de cada hecho.

```sql
create view public.v_kpi_sueldos with (security_invoker = true) as
select
  pe.anio,
  pe.mes,
  l.unidad_negocio_id,
  l.categoria_id,
  l.forma_pago_id,
  p.estado,
  count(*)                                                   as empleados,
  sum(l.base_calculo)                                        as base,
  sum(l.descuento_faltas)                                    as descuento_faltas,
  sum(l.total_aportes)                                       as aportes,
  sum(l.total_contribuciones)                                as contribuciones,
  sum(l.total_ajustes)                                       as ajustes,
  sum(l.neto_relacion_dependencia)                           as neto_rd,
  sum(l.monto_monotributo)                                   as monotributo,
  sum(l.neto_pagar)                                          as neto_pagar,
  sum(l.costo_laboral)                                       as costo_laboral,
  percentile_cont(0.5) within group (order by l.neto_pagar)  as neto_mediano
from public.lineas_planilla l
join public.planillas p on p.id = l.planilla_id
join public.periodos_liquidacion pe on pe.id = p.periodo_id
where p.estado = 'PAGADA'
group by pe.anio, pe.mes, l.unidad_negocio_id, l.categoria_id, l.forma_pago_id, p.estado;
```

```sql
-- Días en que se esperaba que cada empleado trabajara en cada mes. Es el denominador de la tasa de ausentismo.
create view public.v_dias_esperados with (security_invoker = true) as
select
  em.id                        as empleado_id,
  m.mes,
  au.unidad_negocio_id,
  (least(em.fecha_egreso, m.fin_mes, au.vigente_hasta)
    - greatest(em.fecha_ingreso, m.mes, au.vigente_desde) + 1) as dias
from public.empleados em
cross join lateral (
  select d::date as mes, (d + interval '1 month - 1 day')::date as fin_mes
  from generate_series(
    date_trunc('month', em.fecha_ingreso),
    date_trunc('month', coalesce(em.fecha_egreso, current_date)),
    interval '1 month'
  ) d
) m
cross join lateral (
  select eu.unidad_negocio_id, eu.vigente_desde, eu.vigente_hasta
  from public.empleado_unidad_negocio eu
  where eu.empleado_id = em.id
    and greatest(em.fecha_ingreso, m.mes, eu.vigente_desde)
      <= least(em.fecha_egreso, m.fin_mes, eu.vigente_hasta)
) au;
```

```sql
create view public.v_kpi_faltas with (security_invoker = true) as
select
  date_trunc('month', f.fecha_desde)::date  as mes,
  au.unidad_negocio_id,
  f.tipo_falta_id,
  f.estado_justificacion,
  count(*)                                   as faltas,
  sum(f.fecha_hasta - f.fecha_desde + 1)     as dias,
  count(*) filter (where f.estado_justificacion = 'JUSTIFICADA') as justificadas,
  sum(f.fecha_hasta - f.fecha_desde + 1)
    filter (where f.descuenta_sueldo and f.estado_justificacion <> 'JUSTIFICADA') as dias_que_descuentan
from public.faltas f
cross join lateral (
  select eu.unidad_negocio_id
  from public.empleado_unidad_negocio eu
  where eu.empleado_id = f.empleado_id
    and f.fecha_desde >= eu.vigente_desde
    and (eu.vigente_hasta is null or f.fecha_desde <= eu.vigente_hasta)
  limit 1
) au
group by 1, 2, 3, 4;
```

```sql
create view public.v_kpi_sanciones with (security_invoker = true) as
select
  date_trunc('month', s.fecha_aplicacion)::date as mes,
  au.unidad_negocio_id,
  s.nivel_sancion_id,
  count(*)                                   as sanciones,
  count(*) filter (where s.estado = 'VIGENTE' and s.vencimiento_en >= current_date) as vigentes,
  coalesce(sum(n.peso_riesgo)
    filter (where s.estado = 'VIGENTE' and s.vencimiento_en >= current_date), 0)   as peso_vigente
from public.sanciones s
join public.niveles_sancion n on n.id = s.nivel_sancion_id
cross join lateral (
  select eu.unidad_negocio_id
  from public.empleado_unidad_negocio eu
  where eu.empleado_id = s.empleado_id
    and s.fecha_aplicacion >= eu.vigente_desde
    and (eu.vigente_hasta is null or s.fecha_aplicacion <= eu.vigente_hasta)
  limit 1
) au
group by 1, 2, 3;
```

```sql
create view public.v_kpi_vacaciones with (security_invoker = true) as
select
  s.empleado_id,
  au.unidad_negocio_id,
  s.anio_periodo,
  s.dias_corresponden,
  coalesce(sum(sq.dias) filter (where sq.estado = 'APROBADA'), 0)   as aprobadas,
  coalesce(sum(sq.dias) filter (where sq.estado = 'SOLICITADA'), 0)  as solicitadas,
  s.dias_corresponden
    - coalesce(sum(sq.dias) filter (where sq.estado = 'APROBADA'), 0) as pendientes
from public.vacaciones_saldos s
left join public.solicitudes_vacaciones sq
  on sq.empleado_id = s.empleado_id and sq.anio_periodo = s.anio_periodo
cross join lateral (
  select eu.unidad_negocio_id
  from public.empleado_unidad_negocio eu
  where eu.empleado_id = s.empleado_id
    and current_date >= eu.vigente_desde
    and (eu.vigente_hasta is null or current_date <= eu.vigente_hasta)
  limit 1
) au
group by s.empleado_id, au.unidad_negocio_id, s.anio_periodo, s.dias_corresponden;
```

El rol de la aplicación recibe `SELECT` sobre las cinco vistas y permisos por columna sobre las tablas fuente, sujetos a RLS. Los indicadores que cruzan vistas (por ejemplo, la tasa de ausentismo, que divide `v_kpi_faltas` por `v_dias_esperados`) se calculan en la consulta.

## 13. Almacenamiento de archivos

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('certificados-faltas', 'certificados-faltas', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('legajo-documentos', 'legajo-documentos', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('empresa-logo', 'empresa-logo', false, 2097152,
   array['image/jpeg', 'image/png', 'image/webp']);
```

Estos son los tres buckets privados implementados. `sancion-adjuntos` es diseño pendiente, sin migración ni flujo operativo.

El servidor usa `SUPABASE_SECRET_KEY` para subir, eliminar y firmar URLs. La clave no se entrega al navegador y no hay acceso directo a objetos mediante políticas de Storage en el cliente. Las URLs de `certificados-faltas` y `legajo-documentos` vencen a los 60 segundos, y las de `empresa-logo`, a los 300. La autorización se aplica antes de firmar: certificados según RN-FAL-14, documentos del legajo según RN-EMP-13 y logo en la configuración de la empresa activa según UC-40.

## 14. Datos iniciales

El seed crea:

1. Una `empresa`, con sus parámetros por defecto.
2. Los cinco `perfiles` con `es_sistema = true`.
3. Los `permisos` del catálogo y la matriz `perfil_permisos` de `04-uml.md`.
4. Las `formas_pago` iniciales.
5. Los `niveles_sancion` y los `tipos_falta` propuestos.
6. La `escalas_antiguedad` de cuatro filas, que carga el trigger de alta de empresa (incluida la empresa del seed).
7. Los `conceptos` con sus códigos, **sin valores**: las tasas las carga Finanzas.

No crea tasas, ni empleados, ni unidades de negocio reales.
