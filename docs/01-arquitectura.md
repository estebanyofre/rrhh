# Arquitectura

## 1. Resumen

El sistema es un **monolito modular** construido con **DDD táctico** y **TDD**. Se despliega como una sola aplicación Next.js y usa Supabase como proveedor de PostgreSQL, autenticación y almacenamiento de archivos.

| Decisión | Elección | ADR |
|---|---|---|
| Forma general | Monolito modular con capas, en una sola unidad de despliegue | [0001](adr/0001-monolito-modular-con-capas-ddd.md) |
| Acceso a datos | Drizzle ORM sobre el PostgreSQL de Supabase; `supabase-js` solo para Auth y Storage | [0002](adr/0002-drizzle-sobre-el-postgres-de-supabase.md) |
| Historial | Vigencias desde–hasta que nunca se pisan; cada línea de planilla congela los datos usados | [0003](adr/0003-vigencias-con-historial-y-snapshot-en-la-planilla.md) |
| Planilla | Inmutable desde que Finanzas confirma el pago | [0004](adr/0004-planilla-inmutable-desde-el-cierre.md) |
| Autorización | En el caso de uso, con RLS como segunda barrera | [0005](adr/0005-autorizacion-en-casos-de-uso-con-rls.md) |
| Claves primarias | `bigint identity`, salvo `usuarios.id` que es `uuid` | [0006](adr/0006-claves-primarias-bigint-identity.md) |
| Interfaz | Tailwind CSS, primitivas accesibles de shadcn/ui, iconos Lucide y gráficos con Recharts. El diseño está en [`05-diseno-de-interfaz.md`](05-diseno-de-interfaz.md) | — |
| Listados y formularios | Filtros en la URL, acciones por fila con confirmación y alta o edición en pantalla propia | [0007](adr/0007-patron-de-listados-y-formularios.md) |
| Fechas calendario | `DD/MM/YYYY` al mostrar e ingresar en la interfaz; ISO `YYYY-MM-DD` en dominio, aplicación y base | [0008](adr/0008-fecha-dd-mm-yyyy-en-la-interfaz-iso-en-el-backend.md) |
| CUIT/CUIL del empleado | Un solo campo: para una persona empleada son el mismo número | [0010](adr/0010-cuit-cuil-unico-en-el-legajo.md) |
| Logs de error del servidor | Una línea JSON redactada por error (stack, cause, entrada y actor resumido), destino configurable con stdout por defecto | [0014](adr/0014-logs-detallados-de-error-en-servidor.md) |
| Previews de Vercel | Solo `main` compila en Vercel; no hay deploy de preview automático por rama, para no superar el cupo gratuito | [0020](adr/0020-sin-deploys-de-preview-en-vercel.md) |
| Plan gratuito de Vercel y Supabase | `ignoreCommand` omite el build si el commit solo toca documentación, migraciones o workflows; un ping diario evita la pausa por inactividad de Supabase | [0021](adr/0021-limites-del-plan-gratuito-vercel-y-supabase.md) |
| Acceso MCP | Recurso único MCP, audiencia canónica fija vía el hook de Supabase y permisos efectivos acotados por conexión (TK-85); la entrega inicial es solo el core de aplicación, sin endpoint ni despliegue | [0025](adr/0025-acceso-mcp-con-permisos-acotados.md) |

## 2. Cobertura de requisitos

| Requisito | Dónde se resuelve |
|---|---|
| Usuarios del sistema con perfiles distintos | Contexto Identidad y acceso (sección 12) |
| Datos del personal, categorías, sueldo mensual o por hora, historial de cambios de importe | Contexto Personal y categorías; tablas `empleados`, `categorias`, `categoria_precios` |
| Empresa con unidades de negocio y empleados en una unidad específica | Contexto Organización; tabla `empleado_unidad_negocio` |
| Vínculo entre el historial de precios y el historial de pagos | `lineas_planilla.categoria_precio_id` apunta a la versión exacta del precio |
| Sanciones con distinto nivel de riesgo | Contexto Disciplina; catálogo `niveles_sancion` |
| Faltas justificadas con certificado adjunto | Contexto Disciplina; Supabase Storage |
| Organización de vacaciones | Contexto Vacaciones |
| Planilla para Finanzas con varias formas de pago | Contexto Liquidación; catálogo `formas_pago` |
| Indicadores gerenciales, generales y por subgrupo | Contexto Indicadores; vistas `v_kpi_*` |

## 3. Vista general

```mermaid
flowchart TB
    subgraph Cliente
        N[Navegador]
    end
    subgraph "Servidor Next.js"
        MW[Middleware de sesión]
        P[Páginas y acciones de servidor]
        A["application: casos de uso y consultas"]
        D["domain: entidades y reglas"]
    end
    subgraph infrastructure
        RP[Repositorios Drizzle]
        AU[Adaptador de Auth]
        AR[Adaptador de Storage]
        EX[Exportadores]
    end
    PG[(PostgreSQL)]
    SA[Supabase Auth]
    SS[Supabase Storage]

    N -->|HTTPS| MW
    MW --> P
    P --> A
    A --> D
    A --> RP
    A --> AU
    A --> AR
    A --> EX
    RP --> PG
    AU --> SA
    AR --> SS
    SA -.->|verifica la sesión| MW
```

El navegador nunca consulta la base de datos. Todo el acceso a datos pasa por el servidor: página o acción de servidor, caso de uso, repositorio.

## 4. Estilo: monolito modular

- **Una sola unidad de despliegue.** Un repositorio, un build, una migración a la vez. La planilla exige consistencia fuerte entre varios contextos (personal, disciplina, vacaciones y liquidación), y una sola base con transacciones la garantiza.
- **Contextos como módulos.** Cada contexto delimitado es una carpeta en `domain` y otra en `application`, con una interfaz pequeña. Los demás contextos solo se hablan por esa interfaz.
- **Lecturas separadas de escrituras.** Las consultas devuelven DTOs armados con SQL y no pasan por el dominio. Las escrituras sí pasan por agregados que hacen cumplir las reglas.
- **Dominio puro.** `src/domain` no importa Next.js, Supabase ni Drizzle. Se prueba en milisegundos, sin base de datos.

## 5. Contextos delimitados

| Contexto | Qué maneja | Agregados | Se apoya en |
|---|---|---|---|
| Identidad y acceso | Usuarios, perfiles, permisos y alcance | `Usuario` | Organización |
| Organización | Empresa, unidades de negocio y parámetros | `Empresa`, `UnidadNegocio` | — |
| Personal y categorías | Legajos, categorías, precios, asignaciones con vigencia y horarios por empleado | `Empleado`, `Categoria`, `HorarioEmpleado` | Organización |
| Disciplina | Faltas, justificaciones, certificados y sanciones | `Falta`, `Sancion`, `NivelSancion`, `TipoFalta` | Personal, Organización |
| Vacaciones | Saldos, solicitudes, escala de antigüedad y grupos de cobertura | `SaldoVacaciones`, `SolicitudVacaciones`, `EscalaAntiguedad`, `GrupoCobertura` | Personal, Organización |
| Entregas y equipos | Depósitos, catálogo, existencias, entregas al personal, equipos identificados, devoluciones y renovaciones | `Deposito`, `Articulo`, `Equipo`, `Entrega` | Personal |
| Liquidación | Períodos, horas trabajadas y adicionales, recargos, conceptos, presentismo, criterio de horas extra por categoría y planillas | `Planilla`, `Concepto`, `FormaPago`, `PeriodoLiquidacion`, `CargaHoraria`, `RecargoHoras` | Personal, Disciplina, Organización, Vacaciones |
| Indicadores | Lecturas agregadas de los demás contextos | Sin agregados, es de solo lectura | Todos |

## 6. Capas y reglas de dependencia

| Capa | Qué contiene | Puede importar | Nunca importa |
|---|---|---|---|
| `domain` | Entidades, value objects, reglas de negocio, errores de dominio, interfaces de repositorio | Nada fuera de `domain` | Next.js, Supabase, Drizzle, React |
| `application` | Casos de uso, consultas, DTOs, puertos, autorización | `domain` | Next.js, Drizzle, React |
| `infrastructure` | Repositorios concretos, Auth, Storage, exportadores, conexión | `domain`, `application`, Drizzle, Supabase | React, componentes |
| `app` y `components` | Rutas, páginas, acciones de servidor, UI | `application`, DTOs | `domain` (salvo tipos y errores), `infrastructure` (salvo el contenedor) |
| `lib` | Contenedor de dependencias y configuración | Todo | — |

Reglas que se hacen cumplir por herramienta y no por memoria:

- ESLint `no-restricted-imports` prohíbe en `src/domain` todo import que salga de `src/domain`, y en `src/application` los imports de `drizzle-orm`, `@supabase/*` y `next`.
- Un test de arquitectura recorre los imports y falla si `app` o `components` importan `infrastructure` fuera de `src/lib/container.ts`.

## 7. Estructura de carpetas

```
rrhh/
├─ GLOSSARY.md
├─ docs/
│  ├─ 01-arquitectura.md
│  ├─ 02-diseno-entidades.md
│  ├─ 03-der.md
│  ├─ 04-uml.md
│  ├─ adr/
│  └─ diagramas/
├─ src/
│  ├─ domain/
│  │  ├─ shared/                     AggregateRoot, DomainError, Dinero, Tasa, Fecha, Vigencia
│  │  ├─ identidad/                  Usuario.ts, Perfil.ts, Permiso.ts, repositories/
│  │  ├─ organizacion/               Empresa.ts, UnidadNegocio.ts, repositories/
│  │  ├─ personal/                   Empleado.ts, Categoria.ts, Asignacion.ts, Precio.ts, repositories/
│  │  ├─ disciplina/                 Falta.ts, Sancion.ts, NivelSancion.ts, TipoFalta.ts, repositories/
│  │  ├─ vacaciones/                 SaldoVacaciones.ts, SolicitudVacaciones.ts, EscalaAntiguedad.ts, services/, repositories/
│  │  └─ liquidacion/                Planilla.ts, Concepto.ts, FormaPago.ts, services/CalculadorLiquidacion.ts, repositories/
│  ├─ application/
│  │  ├─ shared/                     ContextoUsuario, Autorizacion, UnitOfWork, Puertos (archivos, reloj)
│  │  ├─ <contexto>/comandos/        Un archivo por caso de uso de escritura
│  │  ├─ <contexto>/consultas/       Un archivo por consulta, devuelve DTOs
│  │  └─ <contexto>/<Contexto>Module.ts   Interfaz pública del contexto
│  ├─ infrastructure/
│  │  ├─ persistence/
│  │  │  ├─ drizzle/                 schema.ts, client.ts
│  │  │  ├─ repositories/            DrizzleEmpleadoRepository.ts ...
│  │  │  └─ DrizzleUnitOfWork.ts     Transacción y contexto de usuario
│  │  ├─ supabase/                   cliente de servidor, SupabaseAuth.ts, SupabaseArchivos.ts
│  │  └─ export/                     PlanillaXlsx.ts
│  ├─ app/                           Rutas del App Router, acciones de servidor, middleware.ts
│  ├─ components/
│  │  ├─ ui/                         Sistema de diseño: tokens y componentes base
│  │  └─ <contexto>/                 Tablas, formularios y gráficos de cada área
│  ├─ messages/                      Textos de la interfaz, por idioma
│  └─ lib/                           container.ts, env.ts, sesion.ts
├─ supabase/
│  ├─ config.jsonc                  Configuración local de Supabase, en el formato por defecto de la CLI
│  ├─ migrations/                    SQL versionado, aplicado con la CLI de Supabase
│  └─ seed.sql                       Perfiles, permisos y catálogos iniciales
└─ tests/
   ├─ integration/                   Repositorios y RLS contra Supabase local
   └─ e2e/                           Playwright
```

Convenios:

- Cada agregado tiene su repositorio como interfaz en `domain/<contexto>/repositories/` y su implementación en `infrastructure/persistence/repositories/`. Las implementaciones se llaman `Drizzle<Nombre>Repository`.
- Los tests unitarios viven junto al código que prueban (`Empleado.test.ts`). Los de integración y E2E, en `tests/`.

## 8. Módulos y sus interfaces

Cada contexto publica un solo archivo con su interfaz: comandos, consultas y los errores que puede devolver. La interfaz es también la superficie de prueba: los tests y la UI cruzan el mismo límite.

Ejemplo, contexto Personal:

```ts
export interface PersonalModule {
  comandos: {
    crearEmpleado(cmd: CrearEmpleadoCommand, usuario: ContextoUsuario): Promise<Resultado<EmpleadoId>>;
    editarEmpleado(cmd: EditarEmpleadoCommand, usuario: ContextoUsuario): Promise<Resultado<void>>;
    registrarBaja(cmd: RegistrarBajaCommand, usuario: ContextoUsuario): Promise<Resultado<void>>;
    cambiarUnidad(cmd: CambiarUnidadCommand, usuario: ContextoUsuario): Promise<Resultado<void>>;
    cambiarCategoria(cmd: CambiarCategoriaCommand, usuario: ContextoUsuario): Promise<Resultado<void>>;
    adjuntarDocumento(cmd: AdjuntarDocumentoCommand, usuario: ContextoUsuario): Promise<Resultado<void>>;
  };
  consultas: {
    buscarEmpleados(filtros: FiltrosEmpleado, usuario: ContextoUsuario): Promise<EmpleadoResumen[]>;
    obtenerLegajo(id: EmpleadoId, usuario: ContextoUsuario): Promise<LegajoDetalle | null>;
    historialDeEmpleado(id: EmpleadoId, usuario: ContextoUsuario): Promise<EventoDeLegajo[]>;
  };
}
```

Lo que el llamador debe saber de esta interfaz:

- Todo comando recibe el usuario y verifica permiso y alcance antes de tocar nada. Si no pasa, lanza `DomainError` con código `AUT-SIN-PERMISO`.
- Todo comando corre en una sola transacción. O se aplica entero o no se aplica.
- `crearEmpleado` exige unidad de negocio y categoría iniciales; crea el empleado y sus dos asignaciones en la misma transacción.
- Los errores tienen código estable (por ejemplo `EMP-DNI-DUPLICADO`, `CAT-VIGENCIA-SOLAPADA`). La UI los mapea a mensajes.

El resto de los contextos sigue la misma forma. Sus operaciones se listan en `02-diseno-entidades.md`, sección por sección.

## 9. Flujo de una petición

### 9.1 Escritura: acción de servidor

```mermaid
sequenceDiagram
    actor U as Usuario
    participant N as Navegador
    participant S as Acción de servidor
    participant C as Caso de uso
    participant Dom as Dominio
    participant UoW as Unidad de trabajo
    participant DB as PostgreSQL

    U->>N: Envía el formulario
    N->>S: action(formData)
    S->>S: Valida la entrada con zod
    S->>S: Resuelve el usuario de la sesión
    S->>C: ejecutar(comando, usuario)
    C->>C: Verifica permiso y alcance
    C->>UoW: ejecutar(usuario, trabajo)
    UoW->>DB: BEGIN y set_config de app.usuario_id
    C->>DB: Lee el agregado, con FOR UPDATE si hay competencia
    DB-->>C: Agregado
    C->>Dom: Aplica la regla de negocio
    Dom-->>C: Cambios o DomainError
    C->>DB: Guarda
    UoW->>DB: COMMIT
    C-->>S: Resultado
    S-->>N: Éxito o error de formulario y revalidatePath
```

La acción de servidor es un adaptador fino: valida la entrada, resuelve la sesión, llama al caso de uso y traduce el resultado. No tiene reglas de negocio.

### 9.2 Lectura: componente de servidor

```mermaid
sequenceDiagram
    actor U as Usuario
    participant P as Página, componente de servidor
    participant Q as Consulta
    participant R as Repositorio de lectura
    participant DB as PostgreSQL

    U->>P: GET /personal/empleados
    P->>Q: buscarEmpleados(filtros, usuario)
    Q->>Q: Verifica permiso y recorta por alcance
    Q->>R: Consulta
    R->>DB: SELECT con RLS activa
    DB-->>R: Filas
    R-->>Q: DTOs
    Q-->>P: DTOs
    P-->>U: HTML
```

Reglas de la capa de presentación:

- Los datos se piden en componentes de servidor. En la primera versión ningún componente de cliente consulta la base.
- Las consultas independientes se lanzan en paralelo con `Promise.all`, para no encadenar cascadas de esperas.
- Las secciones lentas (indicadores) van en su propio `<Suspense>`, para que no demoren el resto de la página.
- Las acciones de servidor usan `useActionState` para el estado del formulario.

## 10. Transacciones y contexto de usuario

Un caso de uso de escritura corre dentro de una **unidad de trabajo**:

```ts
interface UnitOfWork {
  ejecutar<T>(usuario: ContextoUsuario, trabajo: (tx: Transaccion) => Promise<T>): Promise<T>;
}
```

La implementación `DrizzleUnitOfWork` hace tres cosas, siempre en este orden:

1. Abre una transacción.
2. Ejecuta `set_config('app.usuario_id', '<id del usuario>', true)`. El `true` hace que el valor viva solo hasta el fin de la transacción.
3. Ejecuta el trabajo y confirma, o revierte si lanza.

La aplicación se conecta con un rol propio, `rrhh_app`, que no es dueño de las tablas ni tiene `BYPASSRLS`. Por eso las políticas RLS se aplican también a la aplicación. El detalle de las políticas está en `03-der.md`.

Otras reglas:

- **Transacciones cortas.** No hay llamadas de red ni trabajo pesado dentro de una transacción. El cálculo de la planilla se hace en memoria y la escritura va después.
- **Bloqueos explícitos donde hay competencia.** Generar o cerrar una planilla hace `SELECT ... FOR UPDATE` de la planilla antes de tocar sus líneas.
- **Sin consultas fuera de transacción.** Hasta las lecturas abren una transacción, porque el contexto de usuario es transaccional.

## 11. Autenticación

- **Proveedor:** Supabase Auth, con correo y contraseña.
- **Sesión en el servidor:** `@supabase/ssr` guarda la sesión en cookies y la refresca en el middleware.
- **Alta de usuarios:** un administrador invita desde la pantalla de usuarios de su empresa. El usuario nace en Supabase Auth y un trigger crea su fila en `usuarios`; el caso de uso crea su **membresía** (`empresa_usuarios`) con perfil y alcance en esa empresa. Si el correo ya existe, no se lo recrea: se crea una membresía `PENDIENTE` que el usuario acepta (UC-54/UC-58).
- **Empresa activa (TK-39):** una cookie httpOnly de sesión guarda la empresa elegida; cada petición la revalida contra la membresía. Con una membresía activa se entra directo; con varias, una página intermedia de elección (`/empresas`); sin ninguna, «sin acceso». El super admin no tiene empresa activa: entra a `/plataforma`.
- **Rutas protegidas:** el middleware redirige a `/login` si no hay sesión. Las rutas públicas son solo `/login` y los enlaces de invitación.
- **Usuario inactivo:** si `usuarios.activo` —o la membresía activa— es falso, o la empresa está suspendida, se corta el acceso en la siguiente petición.
- **El perfil no viaja en el token.** El token de Supabase solo prueba quién es el usuario. Perfil y alcance se leen de la membresía de la empresa activa en cada petición.

### Acceso MCP (TK-85, ADR 0025)

- **Recurso único y audiencia fija.** Hay un único recurso MCP para todo el sistema, sin un recurso por empresa ni por conexión. La audiencia aceptada es una sola audiencia canónica fija, establecida vía el hook de Supabase; un token emitido para otro recurso se rechaza antes de resolver el actor. Las pruebas locales reales del hook constan en los comentarios del ticket TK-85 y este diseño no afirma cumplimiento de RFC 8707.
- **El actor MCP no es una sesión web.** Una conexión MCP queda vinculada a un titular y a una empresa exacta desde su concesión; no usa la cookie de empresa activa ni admite que el cliente declare otra empresa. En cada operación se revalida usuario activo, membresía activa en esa empresa exacta y empresa no suspendida, y se rechaza una conexión revocada o vencida antes de leer o escribir (RN-MCP-01).
- **Doble factor sin bypass.** Si el titular tiene el doble factor activo, la operación exige una sesión verificada y vigente según RN-AUT-22. Un PAT no es una sesión de Supabase Auth y esta decisión no lo da por verificado: cómo lo prueba un acceso no interactivo es un pendiente técnico previo a exponer cualquier endpoint (ADR 0025).
- **Alcance de la entrega inicial.** TK-85 cubre solo el core de aplicación (el actor MCP resuelto en el servidor y las reglas RN-MCP-01 a RN-MCP-03). No hay endpoint MCP, transporte ni despliegue en esta entrega, ni configuración productiva documentada del hook.

## 12. Autorización

### 12.1 Modelo

- **Perfil:** una **membresía** tiene uno (el mismo usuario puede tener perfiles distintos en empresas distintas). Los perfiles del sistema son `ADMIN`, `RRHH`, `FINANZAS`, `JEFE_UNIDAD` y `EMPLEADO`. El super admin no es un perfil: es una cuenta de plataforma sin membresías (TK-39).
- **Permiso:** cada perfil tiene una lista fija de permisos, guardada en `perfil_permisos`. El catálogo de permisos es código.
- **Alcance:** sobre qué unidades puede ejercerlos.

| Perfil | Alcance |
|---|---|
| `ADMIN`, `RRHH`, `FINANZAS` | Toda la empresa |
| `JEFE_UNIDAD` | Las unidades que se le asignaron, al menos una |
| `EMPLEADO` | Solo su propio legajo |

**Regla de acceso propio:** todo usuario vinculado a un legajo suma, para sus propios datos, los permisos de `EMPLEADO`. Un jefe de unidad que también es empleado consulta sus propios recibos sin salir de su perfil.

### 12.2 Algoritmo

Cada caso de uso ejecuta, antes de cualquier operación:

1. ¿El perfil del usuario tiene el permiso que exige la operación? Si no, `AUT-SIN-PERMISO`.
2. ¿El recurso está dentro de su alcance? Para un jefe, que la unidad vigente del empleado esté entre las suyas. Para un empleado, que el recurso sea su propio legajo. Si no, `AUT-FUERA-DE-ALCANCE`.
3. Para escrituras sobre un legajo, el alcance se verifica con la asignación de unidad vigente a la fecha de hoy.

La verificación vive en `application/shared/Autorizacion.ts`. Es una función pura que recibe el usuario, el permiso y el recurso, y se prueba sin base de datos.

**Excepción: documentos sensibles (TK-72, ADR 0024).** Para listar, ver y descargar un documento sensible se exige perfil `ADMIN` o `RRHH` en la empresa activa, con el permiso de lectura correspondiente, y que el documento pertenezca a esa empresa. La URL firmada solo se genera en el servidor tras verificar esos requisitos. La regla alcanza a los certificados de faltas (RN-FAL-14) y a los documentos del legajo pendientes de clasificación o sensibles (RN-EMP-13).

**Acceso MCP (TK-85, ADR 0025, RN-MCP-01 a RN-MCP-03).** Sobre el algoritmo anterior se suman tres cotas, en este orden: el actor se resuelve contra la empresa exacta de la conexión vigente (membresía y empresa activas, conexión no revocada ni vencida, audiencia canónica del recurso único); los permisos efectivos son la **intersección** de los permisos actuales del titular en esa empresa con los concedidos a la conexión, dentro de su alcance habitual; y la **escritura exige concesión explícita de escritura**, distinguida de la lectura aunque el permiso web sirva en la web para escribir. Un PAT con escritura solo se crea con fecha de expiración, sin que esta decisión fije una duración máxima, y solo un `ADMIN` de la misma empresa gestiona conexiones ajenas. La sesión pendiente del doble factor tampoco ejecuta operaciones MCP (RN-AUT-22), sin bypass alguno para el PAT.

### 12.3 RLS como segunda barrera

Las mismas reglas están escritas como políticas RLS. Si un caso de uso tiene un error, la base sigue filtrando. Dos diferencias con la capa de aplicación:

- RLS no reemplaza la verificación del caso de uso. Da un error genérico, no un mensaje útil.
- Un error en una política se detecta en las pruebas de integración, que corren con el rol `rrhh_app`.

## 13. Persistencia

- **Esquema de tablas:** se declara en TypeScript con Drizzle (`infrastructure/persistence/drizzle/schema.ts`). Es la única definición de columnas y tipos.
- **Migraciones:** las genera `drizzle-kit` a partir del esquema y las aplica la CLI de Supabase (`supabase db push`). RLS, triggers, funciones y vistas se escriben a mano en migraciones SQL.
- **Regla práctica:** un cambio de esquema es un commit con el cambio en `schema.ts` y su migración. Nunca uno sin el otro.
- **Conexión:** por el pooler de Supabase en modo transacción. Con ese modo se desactivan las consultas preparadas (`prepare: false`) y se usan transacciones cortas.
- **Roles:** `rrhh_app` es el único rol que usa la aplicación. Tiene `SELECT`, `INSERT` y `UPDATE` solo sobre las tablas que necesita y `DELETE` casi en ninguna. Las migraciones y los seeds corren como el dueño. La aplicación nunca se conecta como `postgres`.

En la fase 0 se hace un spike de una hora para confirmar que la versión vigente de `drizzle-kit` genera migraciones con el nombre que espera la CLI de Supabase. Si no, las migraciones se renombran a mano en el mismo commit.

## 14. Archivos

Tres buckets privados en Supabase Storage:

| Bucket | Qué guarda | Quién sube y quién lee |
|---|---|---|
| `certificados-faltas` | Certificados de justificación | Sube: el titular y ADMIN/RRHH con `faltas:justificar` (UC-18, sin cambios). Lista, ver y descargar: solo ADMIN/RRHH con `disciplina:leer` en la empresa activa (RN-FAL-14, ADR 0024; TK-72) |
| `legajo-documentos` | Documentos del legajo (DNI, contrato, título) | ADMIN y RRHH de la empresa activa; el titular solo puede acceder a los propios clasificados como no sensibles (TK-72, RN-EMP-13). |
| `empresa-logo` | Logo de la empresa | ADMIN con `organizacion:administrar` lo configura y consulta en la pantalla de empresa activa (UC-40). |

`sancion-adjuntos` forma parte del diseño pendiente de evidencias de sanciones. No existe un bucket, una tabla de adjuntos ni un flujo operativo para ese diseño.

Reglas:

- Certificados y documentos del legajo: PDF, JPEG, PNG y WebP, hasta 10 MiB. Logo: JPEG, PNG y WebP, hasta 2 MiB. Los casos de uso y los buckets validan tipos y tamaños.
- Los adjuntos guardan ruta y metadatos en PostgreSQL; la empresa solo guarda `logo_path`. El binario vive en Storage.
- El servidor usa `SUPABASE_SECRET_KEY` para operar Storage y emitir URLs firmadas después de la autorización. El navegador recibe únicamente la URL firmada: 60 segundos para adjuntos (vista previa o descarga según el flujo) y 300 para mostrar el logo. Adjuntar un archivo sensible no habilita a leerlo (RN-FAL-14, RN-EMP-13).

## 15. Dinero, tasas, fechas y redondeo

| Concepto | En código | En base |
|---|---|---|
| Dinero | Entero en centavos, con moneda (`Dinero`) | `numeric(12,2)` |
| Tasa | Entero en milésimas de punto porcentual: 11 % es `11000` (`Tasa`) | `numeric(6,3)` |
| Fecha calendario | Texto ISO `YYYY-MM-DD` (`Fecha`), sin hora ni zona; en la interfaz se muestra y se ingresa como `DD/MM/YYYY` | `date` |
| Momento | `Date` de JavaScript | `timestamptz` |
| Porcentaje de forma de pago | Entero en centésimas de punto: 50 % es `5000` | `numeric(5,2)` |

- Nunca se usa `float` ni `Number` con decimales para dinero.
- El redondeo es half-up a dos decimales y se hace una vez por rubro. Los totales son la suma de rubros ya redondeados, así la suma siempre cierra.
- Las duraciones de horario y adicionales se calculan en minutos enteros. La propuesta de horas se expresa en horas decimales exactas (minutos ÷ 60), sin redondear a cuartos ni a horas enteras; la carga confirmada admite hasta dos decimales. Los recargos de horas y los porcentajes de conceptos usan la misma representación entera en milésimas de punto porcentual.
- La propuesta de horas es una estimación desde horario y datos registrados, no una acreditación de asistencia: no hay fichadas en el alcance aprobado.
- "Hoy" es la fecha calendario en `America/Argentina/Buenos_Aires`.
- La aritmética de fechas (días entre fechas, años cumplidos) vive en `domain/shared/Fecha.ts`, como funciones puras probadas con casos de borde (año bisiesto, fin de mes).
- `DD/MM/YYYY` es solo un formato de presentación: la conversión desde y hacia ISO `YYYY-MM-DD` ocurre en la capa de presentación, al mostrar una fecha y al convertir el ingreso del usuario en una `Fecha`. Dominio, aplicación, persistencia y base trabajan siempre en ISO.

## 16. Errores

- **`DomainError`**: lanza el dominio cuando se rompe una regla. Lleva un código estable y parámetros, por ejemplo `CAT-VIGENCIA-SOLAPADA` con las fechas en conflicto. Los códigos se listan en `02-diseno-entidades.md`.
- **Errores de autorización**: `AUT-SIN-PERMISO` y `AUT-FUERA-DE-ALCANCE`. La UI muestra "No tiene permiso para esa acción" y registra el intento en auditoría.
- **Errores inesperados y logs del servidor** (TK-32, ADR 0014): todo error del servidor queda en **una línea JSON** con `nivel`, `hora`, `operacion`, `requestId`, `ruta`, actor resumido (solo `id`, `perfil`, `permisos`, `alcance` y `empleadoId`), `entrada` ya validada y redactada, y `error` con `stack` y cadena de `cause` acotadas (sin `detail`/`hint`/`query` de Postgres/Drizzle; mensaje truncado a ~500 caracteres). La UI muestra un mensaje genérico y el `digest` de Next.js como código de error; el registro incluye ese mismo digest (calculado con el mismo algoritmo de Next.js, string-hash de mensaje+stack) aun cuando lo escribe el wrapper antes del boundary, así la línea única correlaciona con lo que ve el usuario.
  - **Niveles:** `DomainError` → `warn` (con `codigoDominio` y `parametros`, también con stack); error inesperado → `error`. `LOG_NIVEL` fija el mínimo registrado. Las validaciones de formulario que no lanzan excepción no se registran.
  - **Redacción por campo**, antes de escribir y en el adaptador: por clave (sin distinguir mayúsculas ni tildes) se reemplazan `password`, contraseña/contrasenia, `token`, `secret`, `authorization`, `cookie`, `cuit`, `cuil`, `dni`, `email`, `cbu` y `alias`, también anidados, en arrays/`Set`/`Map` y en `FormData` como mapa de claves. Los archivos quedan como `{tipo, tamano}`, sin nombre ni contenido. Topes: texto >200, arreglos >20, profundidad >5 y tamaño total ~8 KB. Nunca se registra el `FormData` crudo ni objetos completos sin sanitizar.
  - **Cobertura sin duplicar:** el wrapper `conRegistro` de `src/lib/container.ts` envuelve toda la superficie del contenedor (operaciones `contexto.metodo`), registra y relanza la misma instancia sin cambiar ningún mensaje visible. `onRequestError` en `src/instrumentation.ts` cubre lo que llega a Next.js por fuera del contenedor, con headers en allowlist (`x-request-id`, `user-agent` truncado; nunca `cookie` ni `authorization`), `routePath`/`routeType`/`routerKind` y el `digest`. Un `WeakSet` de instancias ya registradas evita el doble registro entre ambas capas.
  - **Correlación:** `src/proxy.ts` genera o conserva el `x-request-id` (UUID), lo propaga como header de la petición hacia el servidor y lo devuelve en la respuesta, también en redirects; no va en cookies ni en la URL.
  - **Destino configurable** por `LOG_DESTINO` detrás del puerto `Logger` (`src/application/shared/Logger.ts`, adaptadores en `src/infrastructure/logging/`, cableado en el contenedor): `consola` (stdout JSON, default, lo que capturan Vercel y la terminal), `base` (tabla `logs_aplicacion` con INSERT solo para `rrhh_app` por una conexión separada fuera de la transacción de negocio y sin lectura desde la aplicación) o `externo` (POST a `LOG_WEBHOOK_URL` con `LOG_WEBHOOK_TOKEN` opcional y timeout ~2 s). Si el destino falla, el logger nunca lanza: descarta el fallo y deja una línea de fallback en consola. Alcance solo servidor: el navegador no envía logs, solo muestra el `digest`.
- **Traducción**: cada acción de servidor convierte `DomainError` en mensaje de formulario. Los demás errores llegan al límite de error de Next.js, ya registrados por el wrapper o por `onRequestError`.

## 17. Indicadores

- **Fuente:** vistas SQL (`v_kpi_sueldos`, `v_kpi_faltas`, `v_kpi_sanciones`, `v_kpi_vacaciones`) definidas en `03-der.md`. Son de solo lectura y heredan RLS de las tablas que consultan (`security_invoker`).
- **Quién calcula:** la base. La aplicación arma los filtros y muestra el resultado. Las definiciones de cada indicador están en `02-diseno-entidades.md`.
- **Qué períodos:** para sueldos solo cuentan planillas cerradas (`PAGADA`), porque es el historial real de pagos.
- **Privacidad:** en sueldos, los grupos con menos de `empresas.umbral_grupo_kpi` empleados (por defecto 3) no muestran importes.
- **Alcance:** un jefe de unidad ve su unidad, porque RLS filtra las filas antes de agregar. Y no ve indicadores de sueldos, porque su perfil no tiene el permiso.
- **Gráficos:** Recharts en componentes de cliente, como islas pequeñas con los datos ya calculados en el servidor. Las mini líneas de las tarjetas son SVG dibujado en el servidor. El diseño de cada pantalla está en `05-diseno-de-interfaz.md`.

## 18. Exportaciones

- **Planilla a Excel:** un `.xlsx` por período, con una hoja por unidad de negocio y una de totales, más la lista de pago (CBU o alias) para Finanzas. Se genera con una librería de hojas de cálculo en el servidor.
- **Recibos de sueldo:** en la primera versión, la línea de planilla se muestra en pantalla con opción de impresión. El PDF llega en la fase 7.
- **Informes de indicadores:** exportación a CSV en la fase 6.

## 19. Pruebas y TDD

| Nivel | Qué prueba | Con qué | Base de datos |
|---|---|---|---|
| Unitario de dominio | Reglas de negocio `RN-*` | Vitest | No |
| Unitario de aplicación | Casos de uso con repositorios en memoria | Vitest | No |
| De componentes | Formularios y tablas | Vitest y Testing Library | No |
| De integración | Repositorios, restricciones y RLS | Vitest contra `supabase start` | Sí, local |
| E2E | Recorridos críticos | Playwright | Sí, local |

Forma de trabajo:

1. Se elige una regla de negocio o un caso de uso.
2. Se escribe el test que la describe, con su código en el nombre (`RN-CAT-03: el precio cambia el primer día del mes`).
3. Se comprueba que falla por la razón correcta.
4. Se escribe el código mínimo para que pase.
5. Se refactoriza con el test en verde y se hace el commit.

Reglas:

- Cada regla `RN-*` tiene al menos un test unitario con su código. Cada caso de uso tiene un test con su código `UC-*`.
- Los repositorios en memoria usados por los tests de aplicación son adaptadores del mismo puerto que los de Drizzle. Ese puerto es real porque tiene dos implementaciones.
- Las pruebas de integración corren con el rol `rrhh_app` y no con `postgres`. Conectadas como superusuario las políticas no se evalúan y el test no probaría nada.
- Cobertura: umbral de ramas sobre `src/domain` y `src/application`. Sin umbral sobre la UI.
- Un test de integración verifica que el rol de la aplicación no es superusuario, no tiene `BYPASSRLS` y no es dueño de tablas.

## 20. CI, entornos y despliegue

**Integración continua** (GitHub Actions, en cada push):

1. `lint` y `typecheck`.
2. Tests unitarios y de componentes.
3. `supabase start`, migraciones y tests de integración.
4. `build`.

**Entornos:**

| Entorno | App | Base |
|---|---|---|
| Local | `next dev` | Supabase local en Docker |
| Staging | Deploy de preview manual (`vercel deploy`; no hay previews automáticos por rama, [0020](adr/0020-sin-deploys-de-preview-en-vercel.md)) | Proyecto Supabase de staging |
| Producción | Deploy automático desde `main` | Proyecto Supabase de producción |

**Límites del plan gratuito:** Vercel omite el build de `main` cuando el commit solo toca `docs/`, `supabase/`, `.github/` o archivos `*.md` (`ignoreCommand` en `vercel.json`), y el workflow `supabase-keepalive` hace un ping diario para que Supabase no pause el proyecto por inactividad ([0021](adr/0021-limites-del-plan-gratuito-vercel-y-supabase.md)).

**Cambios de base:** siempre por migración versionada. En producción, `supabase db push` antes del deploy de la app, y las migraciones son hacia atrás compatibles (primero se agrega, después se usa, más tarde se borra).

**Versiones:** dependencias con versión exacta y lockfile commiteado. Next.js 16.3 o superior, que es la versión que escribe las reglas para agentes (`AGENTS.md`) al ejecutar `next dev`.

## 21. Variables de entorno

| Variable | Dónde se usa | Para qué |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Navegador y servidor | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Navegador y servidor | Clave publicable, para la sesión |
| `SUPABASE_SECRET_KEY` | Solo servidor | Administrar identidad y operar los buckets privados de Supabase Storage (subir, firmar enlaces y eliminar). Nunca se envía al navegador. |
| `APP_URL` | Solo servidor | URL base de la aplicación para construir el enlace de invitación |
| `DATABASE_URL` | Solo servidor | Conexión del pooler en modo transacción, con el rol `rrhh_app` |
| `DATABASE_URL_OWNER` | Solo migraciones | Conexión directa como dueño; nunca en el runtime |
| `APP_TIMEZONE` | Servidor | `America/Argentina/Buenos_Aires` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` | Solo servidor | Correo saliente de avisos (p. ej. resolución de vacaciones). Sin `SMTP_HOST` no se envía correo. En local: Mailpit con `smtp_port` en `supabase/config.jsonc` |
| `LOG_DESTINO` | Solo servidor | Destino de los logs de error: `consola` (stdout JSON, default), `base` (tabla `logs_aplicacion`) o `externo` (webhook). Un valor inválido vuelve a `consola` (ADR 0014) |
| `LOG_NIVEL` | Solo servidor | Nivel mínimo registrado: `debug`, `info` (default), `warn` o `error`. Un valor inválido vuelve a `info` |
| `LOG_WEBHOOK_URL` | Solo servidor | URL del destino `externo`; sin ella, `externo` cae a `consola` |
| `LOG_WEBHOOK_TOKEN` | Solo servidor | Token opcional del webhook externo, como `Authorization: Bearer …`; nunca se registra en los logs |
| `FERIADOS_API_URL` | Solo servidor | URL base de la API pública de feriados para importar el calendario del año (UC-102, TK-103). Sin configurar se usa `https://api.argentinadatos.com/v1/feriados` |

Ninguna variable con `NEXT_PUBLIC_` lleva una clave secreta.

### Arranque del primer administrador

Después de aplicar las migraciones, ejecutar `npm run db:superadmin:crear` (TK-39) con `DATABASE_URL_OWNER`, `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SECRET_KEY` del mismo proyecto, más `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_NOMBRES` y `SUPERADMIN_APELLIDO`. Crea la única cuenta de plataforma, sin membresía en ninguna empresa; las credenciales de arranque se usan solo para este comando. Si la base no tiene perfiles, el script instala el catálogo generado en `supabase/catalogo-identidad.sql`, sin cargar `supabase/seed.sql` ni sus datos de demostración. Si el correo ya es super admin, no cambia usuarios ni contraseñas; después, el super admin crea cada empresa con su primer administrador desde `/plataforma` (UC-53).

Para probar invitaciones en local, usar `APP_URL=http://127.0.0.1:3000`, abrir la aplicación en esa misma dirección y leer el correo en Mailpit. En el proyecto publicado, incluir `${APP_URL}/auth/aceptar` en las URLs de redirección permitidas de Auth y usar `supabase/templates/invite.html` como plantilla de invitación. Si no se pueden personalizar las plantillas con el SMTP predeterminado, configurar un proveedor SMTP propio.

## 22. Fuera de alcance de la primera versión

Para que el alcance no crezca en silencio, quedan explícitamente afuera:

- SAC (aguinaldo), adelantos y liquidación final.
- Licencias (maternidad, paternidad, examen) y un calendario maestro de feriados; el feriado puntual se carga como excepción del horario de cada empleado.
- Exportaciones impositivas o previsionales (AFIP, SIJP).
- Aprobación de vacaciones en varios niveles. La advertencia de cobertura por grupos (TK-20, M3.1) no aprueba en niveles ni bloquea: solo avisa.

La operación con **varias empresas** entró con TK-39 (ADR 0015): membresías con perfil por empresa, una empresa activa por sesión y un super admin de plataforma sin acceso a datos de empresa.
- Notificaciones por correo y recibos en PDF (fase 7).

La ampliación aprobada por el TK-20 (`docs/07-plan-de-mejoras-operativas.md`) agrega horarios, cruce de faltas, horas adicionales, propuesta/corrección de horas con recargos configurables, cobertura de vacaciones solo con advertencia, conceptos por etapa/base/orden y presentismo con decisión manual. Esas reglas se implementan ticket por ticket y no alteran las protecciones de planillas pagadas (ADR 0004).

TK-67 agrega el criterio de horas extra por categoría (diario o mensual, excluyentes) con su liquidación separada en la planilla, y revisa el presentismo con efecto configurable y revisión visible en el borrador (ADR 0022, RN-LIQ-38 a RN-LIQ-46). Las vigencias de presentismo anteriores conservan su criterio; las planillas pagadas no cambian (ADR 0003 y ADR 0004).

## 23. Riesgos

| Riesgo | Mitigación |
|---|---|
| Tasas y reglas laborales mal cargadas | El sistema no tiene tasas en código. Las carga Finanzas y las valida un contador antes del primer cierre |
| Reparto entre relación de dependencia y monotributo cuestionado | Es una decisión legal de la empresa. El sistema lo registra y lo deja auditable |
| Una regla de negocio cambia después de pagar | Las planillas cerradas son inmutables. La corrección es un ajuste en el período siguiente |
| Filtros de alcance inconsistentes entre la app y la base | Las políticas RLS se prueban con el mismo rol que usa la app |
| Datos de sueldos expuestos a quien no corresponde | Autorización en el caso de uso, RLS, umbral mínimo por grupo en indicadores |
| El equipo saltea el TDD | El test lleva el código de la regla y se revisa en el PR |

## 24. Fases de construcción

| Fase | Entregable | Depende de |
|---|---|---|
| 0 | Andamio, Drizzle, Supabase local, CI, rol `rrhh_app`, RLS base | — |
| 1 | Login, perfiles, empresa y unidades de negocio | 0 |
| 2 | Legajo, categorías, cambio de precio y de categoría con historial | 1 |
| 3 | Faltas con certificado, niveles y sanciones | 2 |
| 4 | Saldos, solicitudes y calendario de vacaciones | 2 |
| 5 | Horas, conceptos, planilla, ajustes, envío a Finanzas y cierre | 2, 3 |
| 6 | Vistas de indicadores y tableros | 5 |
| 7 | Auditoría, notificaciones, recibos PDF, despliegue | 6 |

Cada fase termina con su flujo funcionando de punta a punta y con sus tests en verde.
