# UML

Casos de uso, permisos y flujos del sistema. El vocabulario es el de [`GLOSSARY.md`](../GLOSSARY.md) y las reglas, las de [`02-diseno-entidades.md`](02-diseno-entidades.md).

## 1. Actores

| Actor | Perfil | Qué busca |
|---|---|---|
| Admin | `ADMIN` | Configurar la empresa y controlar el acceso |
| RRHH | `RRHH` | Administrar el personal, la disciplina, las vacaciones y armar la planilla |
| Finanzas | `FINANZAS` | Pagar los sueldos y seguir el costo laboral |
| Jefe de unidad | `JEFE_UNIDAD` | Gestionar la disciplina y las vacaciones de su unidad |
| Empleado | `EMPLEADO` | Consultar sus datos, justificar sus faltas y pedir vacaciones |
| Super admin | Plataforma (sin perfil de empresa) | Crear empresas y su primer administrador, suspenderlas y ver estadísticas agregadas (TK-39) |

Admin tiene todos los permisos **de su empresa**. El perfil se asigna por membresía: en la empresa activa (RN-AUT-10 a RN-AUT-14). En el catálogo figura como actor quien suele ejecutar el caso de uso.

**Acceso MCP (TK-85, ADR 0025).** MCP no es un actor ni un perfil nuevo: el actor sigue siendo el usuario titular de la conexión, con su membresía en la **empresa exacta** de esa conexión (RN-MCP-01). El super admin, sin membresía, no opera datos de empresa por MCP, y un ADMIN solo gestiona las conexiones ajenas de su misma empresa (RN-MCP-03).

## 2. Catálogo de casos de uso

| UC | Caso de uso | Actores | Permiso |
|---|---|---|---|
| UC-01 | Iniciar sesión | Todos | — |
| UC-02 | Invitar usuario y asignar perfil | Admin, RRHH | `usuarios:administrar` |
| UC-03 | Modificar perfil y alcance | Admin | `usuarios:administrar` |
| UC-04 | Activar o desactivar usuario | Admin | `usuarios:administrar` |
| UC-05 | Gestionar unidades de negocio | Admin | `organizacion:administrar` |
| UC-06 | Crear empleado | RRHH | `personal:escribir` |
| UC-07 | Editar datos del empleado | RRHH | `personal:escribir` |
| UC-08 | Registrar baja | RRHH | `personal:escribir` |
| UC-09 | Cambiar de unidad de negocio | RRHH | `personal:escribir` |
| UC-10 | Gestionar categorías | RRHH | `categorias:administrar` |
| UC-11 | Cambiar precio de categoría | RRHH | `categorias:administrar` |
| UC-12 | Cambiar categoría de un empleado | RRHH | `categorias:administrar` |
| UC-13 | Consultar legajo e historial | RRHH, Jefe, Finanzas, Empleado | `personal:leer` |
| UC-14 | Adjuntar documento al legajo | RRHH | `personal:escribir` |
| UC-15 | Invitar un empleado a la autogestión | Admin, RRHH | `usuarios:administrar` |
| UC-16 | Gestionar tipos de falta y niveles | Admin, RRHH | `disciplina:administrar` |
| UC-17 | Registrar falta | RRHH, Jefe | `faltas:registrar` |
| UC-18 | Presentar justificación | Empleado, RRHH | `faltas:justificar` |
| UC-19 | Revisar justificación | RRHH, Jefe | `faltas:revisar` |
| UC-20 | Registrar sanción | RRHH, Jefe | `sanciones:registrar` |
| UC-21 | Anular sanción | RRHH | `sanciones:anular` |
| UC-22 | Gestionar escala de antigüedad | RRHH | `vacaciones:administrar` |
| UC-23 | Calcular saldos del período | RRHH | `vacaciones:administrar` |
| UC-24 | Solicitar vacaciones | Empleado, Admin, RRHH | `vacaciones:solicitar` |
| UC-25 | Aprobar o rechazar solicitud | Jefe, RRHH | `vacaciones:aprobar` |
| UC-26 | Cancelar solicitud | Empleado, RRHH | `vacaciones:solicitar` |
| UC-27 | Ver calendario de vacaciones | RRHH, Jefe, Finanzas | `vacaciones:leer` |
| UC-28 | Gestionar conceptos y tasas | Finanzas, RRHH | `conceptos:administrar` |
| UC-29 | Cargar horas trabajadas | RRHH, Jefe | `horas:cargar` |
| UC-30 | Generar o recalcular planilla | RRHH | `planilla:generar` |
| UC-31 | Cargar ajustes | RRHH | `planilla:generar` |
| UC-32 | Enviar planilla a Finanzas | RRHH | `planilla:enviar` |
| UC-33 | Devolver planilla | Finanzas, RRHH | `planilla:devolver` |
| UC-34 | Confirmar pago | Finanzas | `planilla:pagar` |
| UC-35 | Exportar planilla | Finanzas, RRHH | `planilla:leer` |
| UC-36 | Ver tablero de indicadores | Admin, RRHH, Finanzas, Jefe | según el bloque (sección 3.3) |
| UC-37 | Exportar informe | Admin, RRHH, Finanzas | según el bloque |
| UC-38 | Consultar mis recibos | Empleado | `planilla:leer` |
| UC-39 | Actualizar mis datos de contacto | Empleado | `miperfil:editar` |
| UC-40 | Configurar la empresa | Admin | `organizacion:administrar` |
| UC-41 | Configurar el horario de un empleado | RRHH | `personal:escribir` |
| UC-42 | Cargar horas adicionales | RRHH, Jefe | `horas:cargar` |
| UC-43 | Configurar recargos de horas | Finanzas, RRHH | `conceptos:administrar` |
| UC-44 | Gestionar grupos de cobertura de vacaciones | Admin, RRHH | `vacaciones:administrar` |
| UC-45 | Configurar presentismo por categoría | Finanzas, RRHH | `conceptos:administrar` |
| UC-46 | Decidir presentismo en el borrador | RRHH | `planilla:generar` |
| UC-47 | Administrar depósitos, artículos, variantes y equipos | Admin, RRHH | `equipos:administrar` |
| UC-48 | Registrar movimientos de stock (ingreso, ajuste, traslado) | Admin, RRHH | `equipos:operar` |
| UC-49 | Registrar entrega en el legajo | Admin, RRHH | `equipos:operar` |
| UC-50 | Registrar devolución | Admin, RRHH | `equipos:operar` |
| UC-51 | Consultar entregas, equipos, depósitos y existencias | Admin, RRHH, Jefe, Empleado | `equipos:leer` |
| UC-52 | Consultar renovaciones próximas y vencidas | Admin, RRHH, Jefe | `equipos:leer` |
| UC-53 | Crear empresa e invitar al primer administrador | Super admin | Plataforma |
| UC-54 | Invitar a un usuario existente a la empresa | Admin, RRHH | `usuarios:administrar` |
| UC-55 | Elegir o cambiar la empresa activa | Usuario con membresía | — |
| UC-56 | Suspender o reactivar una empresa | Super admin | Plataforma |
| UC-57 | Ver estadísticas de plataforma | Super admin | Plataforma |
| UC-58 | Aceptar o rechazar una invitación a una empresa | Usuario invitado | — |
| UC-59 | Solicitar el restablecimiento de la contraseña por correo | Todos (sin sesión) | — |
| UC-60 | Generar un enlace de restablecimiento para un usuario | Admin, RRHH | `usuarios:administrar` |
| UC-61 | Listar usuarios de todas las empresas | Super admin | Plataforma |
| UC-62 | Modificar una membresía: estado, perfil y unidades | Super admin | Plataforma |
| UC-63 | Editar nombre y apellido de un usuario | Super admin | Plataforma |
| UC-64 | Generar un enlace de recuperación como super admin | Super admin | Plataforma |
| UC-65 | Activar el doble factor | Todos (propio) | Sesión iniciada |
| UC-66 | Verificar el código al iniciar sesión | Todos (propio, sesión pendiente) | — |
| UC-67 | Usar un código de respaldo | Todos (propio, sesión pendiente) | — |
| UC-68 | Regenerar los códigos de respaldo | Todos (propio, sesión verificada) | — |
| UC-69 | Listar y revocar dispositivos recordados | Todos (propio, sesión verificada) | — |
| UC-70 | Desactivar el doble factor | Todos (propio, sesión verificada) | — |
| UC-71 | Restablecer el doble factor de un usuario de su empresa | Admin, RRHH | `usuarios:administrar` |
| UC-72 | Restablecer el doble factor como super admin | Super admin | Plataforma |
| UC-73 | Configurar horas extra por categoría | Admin, RRHH | `categorias:administrar` |
| UC-75 | Gestionar calendario de feriados | Admin, RRHH | `feriados:administrar` |
| UC-76 | Confirmar trabajo en un feriado | Admin, RRHH | `feriados:administrar` |
| UC-77 | Configurar franja nocturna por categoría | Admin, RRHH | `categorias:administrar` |
| UC-78 | Clasificar documento del legajo | Admin, RRHH | `personal:escribir` |
| UC-79 | Eliminar documentación laboral | Admin, RRHH | `personal:escribir` (legajo) o `faltas:justificar` (certificado) |
| UC-80 | Gestionar bloqueos de conservación de documentos | Admin, RRHH | `personal:escribir` (legajo) o `disciplina:leer` (certificado) |
| UC-81 | Tramitar solicitudes del titular sobre sus documentos | Titular vinculado; Admin y RRHH atienden | `personal:leer` (propio) |
| UC-82 | Asignar régimen laboral a un legajo | Admin, RRHH | `personal:escribir` |
| UC-83 | Gestionar establecimientos | Admin, RRHH | `personal:escribir` / `personal:leer` |
| UC-84 | Consultar novedad de inicio de goce de vacaciones | Admin, RRHH | `vacaciones:administrar` |
| UC-85 | Gestionar tipos de licencia de la empresa | Admin, RRHH | `licencias:administrar` / `licencias:leer` |
| UC-86 | Solicitar licencia propia o cargar una autorizada | Empleado, Jefe, RRHH, Admin | `licencias:solicitar` / `licencias:cargar` |
| UC-87 | Aprobar o rechazar una licencia | RRHH, Admin, Jefe (sin certificado) | `licencias:aprobar` |
| UC-88 | Consultar novedad de inicio de licencia | Admin, RRHH | `licencias:administrar` |
| UC-89 | Cancelar una solicitud de licencia | Empleado, RRHH, Admin | `licencias:solicitar` |
| UC-90 | Emitir o reemitir el recibo de una línea pagada | RRHH, Admin | `recibos:emitir` |
| UC-91 | Registrar la entrega de un recibo emitido | RRHH, Admin (manual) / Empleado (descarga web) | `recibos:emitir` / `planilla:leer` |
| UC-92 | Registrar la validación de servicio independiente de un legajo | RRHH, Admin | `personal:escribir` |
| UC-93 | Registrar y consultar pagos de servicios independientes | RRHH, Admin, Finanzas (consulta) | `servicios:registrar` / `servicios:leer` |
| UC-94 | Exportar la liquidación del período para el estudio | RRHH, Admin | `conciliacion:exportar` |
| UC-95 | Importar los resultados del estudio | RRHH, Admin | `conciliacion:importar` |
| UC-96 | Consultar la conciliación y registrar rectificativas | RRHH, Admin | `conciliacion:exportar` / `conciliacion:importar` |
| UC-97 | Registrar el reingreso de un legajo egresado | RRHH, Admin | `personal:escribir` |
| UC-98 | Guardar la constancia de registración ante ARCA | RRHH, Admin | `personal:escribir` |
| UC-99 | Registrar la entrega de certificados del egreso | RRHH, Admin | `personal:escribir` |
| UC-100 | Consultar pendientes de registración y de certificados | RRHH, Admin | `personal:escribir` |
| UC-101 | Configurar porcentajes de pago de días especiales | Finanzas, RRHH | `conceptos:administrar` |
| UC-102 | Importar feriados del año | Admin, RRHH | `feriados:administrar` |
| UC-74 | Liquidar horas extra en la planilla | RRHH | `planilla:generar` |

UC-47 a UC-52 (TK-19) manejan entregas, equipos, depósitos y renovaciones separados de los datos personales (RN-EQU-01 a RN-EQU-12). Solo Admin y RRHH operan; un jefe solo consulta sus unidades y un empleado solo su legajo. Finanzas no accede por tener `personal:leer`. La constancia de entrega de ropa/EPP (Resolución SRT 299/2011) puede enlazarse a un documento del legajo; el circuito formal con Higiene y Seguridad se acuerda antes de producción.

UC-38 y UC-39 aplican a todo usuario vinculado a un legajo, sea cual sea su perfil. UC-41 guarda una nueva vigencia de horario (RN-HOR-01) con reglas semanales, mensuales y excepciones (RN-HOR-02 a RN-HOR-08); consultar el horario forma parte de UC-13 con `personal:leer`, y un legajo sin horario queda «Sin horario configurado» con carga manual de horas (RN-HOR-09). UC-42 carga horas adicionales por empleado y fecha con motivo y auditoría; el cruce de cada falta con la jornada (RN-FAL-11 a RN-FAL-13) se muestra en el detalle de falta (UC-19). UC-29 propone horas desde el horario (RN-LIQ-27 y RN-LIQ-28), las confirma o corrige con motivo (RN-LIQ-30 a RN-LIQ-32) y usa los recargos de UC-43 (RN-LIQ-26). UC-44 configura grupos de cobertura; la advertencia no bloquea UC-24 ni UC-25 (RN-VAC-13 a RN-VAC-16). UC-28 se amplía en M4.1 con alcance, etapa, base, forma y orden (RN-LIQ-33 a RN-LIQ-37); UC-45 configura el presentismo por categoría y UC-46 lo decide en borrador (RN-LIQ-38 a RN-LIQ-41). TK-67 reescribe el criterio de UC-45/UC-46 (efecto configurable, revisión visible en la fila y pago íntegro al rechazar la reducción, conservando el criterio anterior en las vigencias guardadas) y suma UC-73 (criterio de horas extra por categoría, `categorias:administrar`, desde el detalle de la categoría), la clasificación normal/extra dentro de UC-29 y su liquidación en la generación de planilla como UC-74 (RN-LIQ-42 a RN-LIQ-46, ADR 0022). TK-103 suma UC-101 (porcentajes de pago de días especiales por caso y vigencia, `conceptos:administrar`, con validación del contador) y UC-102 (importar los feriados del año desde la fuente externa, con previsualización y confirmación, `feriados:administrar`); extiende UC-75 con la marca «paga si no trabaja» del día no laborable y UC-76 a los días no laborables, y liquida todo en la generación de UC-30/UC-74 como detalle separado por caso (RN-LIQ-51 a RN-LIQ-55, ADR 0034), sin pagar dos veces los minutos confirmados como recargo de horas extra.

## 3. Permisos

### 3.1 Perfiles

| Perfil | Alcance | Descripción |
|---|---|---|
| `ADMIN` | Toda la empresa | Configura y controla. Tiene todos los permisos |
| `RRHH` | Toda la empresa | Operación diaria del personal. No confirma pagos |
| `FINANZAS` | Toda la empresa | Lee y exporta planillas, las devuelve o paga, administra conceptos y tasas |
| `JEFE_UNIDAD` | Sus unidades | Disciplina, horas y vacaciones de su unidad. Nunca ve sueldos |
| `EMPLEADO` | Su legajo | Sus datos, sus faltas, sus vacaciones y sus recibos |

### 3.2 Matriz perfil y permiso

| Permiso | ADMIN | RRHH | FINANZAS | JEFE_UNIDAD | EMPLEADO |
|---|---|---|---|---|---|
| `organizacion:administrar` | Sí | | | | |
| `usuarios:administrar` | Sí | Sí | | | |
| `personal:leer` | Sí | Sí | Sí | Sí | Sí |
| `personal:escribir` | Sí | Sí | | | |
| `categorias:administrar` | Sí | Sí | | | |
| `disciplina:administrar` | Sí | Sí | | | |
| `disciplina:leer` | Sí | Sí | | Sí | Sí |
| `faltas:registrar` | Sí | Sí | | Sí | |
| `faltas:justificar` | Sí | Sí | | | Sí |
| `faltas:revisar` | Sí | Sí | | Sí | |
| `sanciones:registrar` | Sí | Sí | | Sí | |
| `sanciones:anular` | Sí | Sí | | | |
| `vacaciones:administrar` | Sí | Sí | | | |
| `vacaciones:solicitar` | Sí | Sí | | | Sí |
| `vacaciones:aprobar` | Sí | Sí | | Sí | |
| `vacaciones:leer` | Sí | Sí | Sí | Sí | Sí |
| `conceptos:administrar` | Sí | Sí | Sí | | |
| `horas:cargar` | Sí | Sí | | Sí | |
| `planilla:generar` | Sí | Sí | | | |
| `planilla:enviar` | Sí | Sí | | | |
| `planilla:devolver` | Sí | Sí | Sí | | |
| `planilla:pagar` | Sí | | Sí | | |
| `planilla:leer` | Sí | Sí | Sí | | Sí |
| `reportes:sueldos` | Sí | Sí | Sí | | |
| `reportes:disciplina` | Sí | Sí | | Sí | |
| `reportes:vacaciones` | Sí | Sí | Sí | Sí | |
| `miperfil:editar` | Sí | Sí | Sí | Sí | Sí |
| `equipos:administrar` | Sí | Sí | | | |
| `equipos:operar` | Sí | Sí | | | |
| `equipos:leer` | Sí | Sí | | Sí | Sí |

Un "Sí" en la columna de `JEFE_UNIDAD` o `EMPLEADO` siempre queda acotado por el alcance del perfil.

**Excepción para documentos sensibles (TK-72, ADR 0024, RN-FAL-14):** un "Sí" en la matriz no basta para ver el archivo. Listar, ver y descargar un documento sensible exige además perfil `ADMIN` o `RRHH` con el permiso correspondiente activo en la **empresa activa**. Así, aunque `disciplina:leer` lo tienen también `JEFE_UNIDAD` y `EMPLEADO`, ninguno de los dos accede a los certificados de faltas; tampoco Finanzas ni el super admin (sin membresía). Subir un certificado sigue la vía de UC-18 (`faltas:justificar`) y no se altera en esta entrega: adjuntar no habilita a leer el archivo.

**Excepción MCP (TK-85, ADR 0025, RN-MCP-01 a RN-MCP-03):** un "Sí" en la matriz tampoco basta por MCP. Los permisos efectivos por operación son la **intersección** de los permisos actuales del titular en la empresa exacta de la conexión con los concedidos a la conexión, dentro de su alcance habitual. La lectura requiere concesión de lectura y la escritura, **concesión explícita de escritura**: que un permiso web sirva para escribir en la web no convierte una concesión de lectura MCP en escritura. Un PAT de escritura solo se crea con expiración —sin duración máxima definida en esta decisión— y solo un `ADMIN` de la misma empresa gestiona conexiones ajenas.

### 3.3 Caso de uso y permiso de los indicadores

| Bloque del tablero (UC-36, UC-37) | Permiso |
|---|---|
| Sueldos y costo laboral | `reportes:sueldos` |
| Faltas y sanciones | `reportes:disciplina` |
| Vacaciones | `reportes:vacaciones` |

Cada bloque se muestra solo si el usuario tiene el permiso. Un jefe ve disciplina y vacaciones de su unidad, y nada de sueldos.

## 4. Diagrama de casos de uso

Está en [`diagramas/casos-de-uso.puml`](diagramas/casos-de-uso.puml), en PlantUML, porque Mermaid no tiene diagramas de casos de uso.

## 5. Flujos críticos

### 5.1 UC-11: cambiar el precio de una categoría

**Precondición:** la categoría existe y tiene un precio vigente.
**Postcondición:** el precio anterior quedó cerrado el día anterior, el nuevo quedó vigente y ninguno de los dos se puede modificar después.

```mermaid
sequenceDiagram
    actor R as RRHH
    participant S as Acción de servidor
    participant UC as Caso de uso
    participant Dom as Categoria
    participant DB as PostgreSQL

    R->>S: Importe, mes de inicio, motivo
    S->>UC: ejecutar(comando, usuario)
    UC->>UC: Permiso categorias:administrar
    UC->>DB: Abrir transacción, fijar usuario y bloquear la categoría
    DB-->>Dom: Categoria con sus precios
    UC->>Dom: nuevoPrecio(importe, desde, motivo)
    alt La fecha no es día 1 o no es posterior al precio vigente
        Dom-->>UC: DomainError CAT-FECHA-NO-PRIMER-DIA o CAT-VIGENCIA-SOLAPADA
    else Datos válidos
        Dom->>Dom: Cierra el precio vigente el día anterior
        Dom->>Dom: Agrega el precio nuevo
        UC->>DB: UPDATE del precio anterior e INSERT del nuevo
        UC->>DB: COMMIT
        UC->>UC: Avisa si el cambio es retroactivo sobre un período pagado
        UC-->>S: Historial de precios actualizado
    end
    S-->>R: Pantalla de la categoría
```

### 5.2 UC-17, UC-18 y UC-19: falta con certificado y revisión

**Precondición:** el empleado está activo en la fecha de la falta.
**Postcondición:** la falta tiene un estado de justificación y, si se justificó, al menos un certificado asociado.

```mermaid
sequenceDiagram
    actor J as Jefe de unidad
    actor E as Empleado
    participant S as Servidor Next.js
    participant UC as Caso de uso
    participant ST as Supabase Storage
    participant DB as PostgreSQL

    J->>S: Registra la falta del empleado
    S->>UC: Registrar falta
    UC->>UC: Permiso faltas:registrar y alcance de unidad
    UC->>DB: INSERT de la falta en SIN_JUSTIFICAR
    E->>S: Sube el certificado y escribe la justificación
    S->>UC: Presentar justificación
    UC->>UC: Permiso faltas:justificar y alcance (falta propia, o empresa activa para ADMIN/RRHH)
    UC->>UC: Valida tipo y tamaño del archivo
    UC->>ST: Sube el archivo al bucket privado
    UC->>DB: INSERT del adjunto y UPDATE a PENDIENTE_REVISION
    alt Falla la transacción
        UC->>ST: Borra el archivo subido
    end
    J->>S: Aprueba la justificación
    S->>UC: Revisar justificación
    UC->>UC: Permiso faltas:revisar y alcance de unidad
    UC->>DB: SELECT de la falta con bloqueo
    UC->>DB: UPDATE a JUSTIFICADA
    S-->>J: Falta justificada
```

UC-18 tiene dos vías con el mismo recorrido (TK-47, ADR 0018): el empleado presenta la justificación de su propia falta, y ADMIN o RRHH —con `faltas:justificar` activo en la empresa activa— puede presentarla sobre cualquier falta de esa empresa, con el mismo texto, certificado exigible (RN-FAL-05) y paso a `PENDIENTE_REVISION` (RN-FAL-07); el jefe de unidad no tiene el permiso y no presenta justificantes.

Leer el certificado es una operación distinta de adjuntarlo (TK-72, ADR 0024, RN-FAL-14): el listado, la vista previa y la descarga de los certificados de una falta solo están disponibles para `ADMIN` o `RRHH` con `disciplina:leer` activo sobre la empresa activa de esa falta. El titular que adjuntó su certificado, el jefe que revisa la justificación (UC-19) y cualquier otro perfil no reciben el listado ni la URL firmada; resolver la justificación no cambia (RN-FAL-06). Los documentos del legajo siguen su propia clasificación (UC-78, RN-EMP-13).

### 5.3 UC-24 y UC-25: solicitar y aprobar vacaciones

**Precondición:** el saldo del período está calculado y el período ya se puede pedir.
**Postcondición:** la solicitud aprobada descuenta días del saldo.

```mermaid
sequenceDiagram
    actor E as Empleado
    actor A as Aprobador
    participant S as Servidor Next.js
    participant UC as Caso de uso
    participant DB as PostgreSQL

    E->>S: Solicita vacaciones entre dos fechas
    S->>UC: Solicitar vacaciones
    UC->>UC: Permiso vacaciones:solicitar y legajo propio
    UC->>DB: Lee el saldo del período elegido
    UC->>UC: Comprueba que el saldo existe y que el período ya se puede pedir
    UC->>DB: INSERT de la solicitud en SOLICITADA
    A->>S: Aprueba la solicitud
    S->>UC: Aprobar solicitud
    UC->>UC: Permiso vacaciones:aprobar y alcance de unidad
    UC->>DB: Bloquea el saldo y lee las solicitudes aprobadas
    alt Los días superan el saldo o las fechas se superponen
        UC-->>S: DomainError VAC-SALDO-INSUFICIENTE o VAC-SOLAPADA
    else Datos válidos
        UC->>DB: UPDATE a APROBADA
    end
    S-->>A: Resultado
```

M1.4: el mismo recorrido sirve cuando Admin (o RRHH) carga las vacaciones de otro empleado: elige el legajo con el buscador, ve el saldo de ese período y guarda; la solicitud queda `SOLICITADA` auditando quién la cargó y para qué empleado, y un aprobador la resuelve con UC-25. Un empleado solo puede cargar para sí, también sin legajo vinculado.

M3.1 (UC-44): al elegir fechas y al aprobar, el sistema suma la advertencia de cobertura por jornada programada. Las vacaciones aprobadas cuentan para la cobertura mínima y las pendientes advierten; ninguna advertencia bloquea UC-24 ni UC-25. El mensaje muestra grupo y fechas afectadas sin exponer empleados fuera del alcance del actor (RN-VAC-13 a RN-VAC-16).

### 5.4 UC-30: generar o recalcular la planilla

**Precondición:** el período de liquidación existe y no tiene planilla pagada.
**Postcondición:** la planilla queda en `BORRADOR`, con una línea por empleado y los datos congelados.

```mermaid
sequenceDiagram
    actor R as RRHH
    participant S as Acción de servidor
    participant UC as Caso de uso
    participant F as Fuente de datos de liquidación
    participant Calc as CalculadorLiquidacion
    participant DB as PostgreSQL

    R->>S: Generar la planilla del período
    S->>UC: ejecutar(comando, usuario)
    UC->>UC: Permiso planilla:generar
    UC->>DB: Crea o bloquea la planilla en BORRADOR
    UC->>F: datosParaLiquidar(periodo)
    F->>DB: Empleados activos, con categoría y precio al primer día trabajado
    F->>DB: Faltas del período, horas cargadas, conceptos y tasas
    F-->>UC: Datos de cada empleado
    loop Por cada empleado
        UC->>Calc: calcular(datos)
        Calc-->>UC: Línea con detalles y alertas
    end
    UC->>UC: Conserva los ajustes manuales ya cargados
    UC->>DB: Reemplaza las líneas e inserta los detalles
    UC->>DB: UPDATE de los totales de la planilla
    UC-->>S: Cuántas líneas quedaron bloqueadas o con advertencia
    S-->>R: Planilla en borrador
```

El cálculo corre en memoria, fuera de la transacción. La transacción solo bloquea la planilla, lee y escribe.

### 5.5 UC-32, UC-33 y UC-34: enviar, devolver y pagar

**Precondición:** la planilla está en `BORRADOR`.
**Postcondición:** desde `PAGADA` la planilla es inmutable.

```mermaid
sequenceDiagram
    actor R as RRHH
    actor F as Finanzas
    participant S as Servidor Next.js
    participant UC as Caso de uso
    participant DB as PostgreSQL

    R->>S: Enviar a Finanzas
    S->>UC: Enviar planilla
    UC->>UC: Permiso planilla:enviar
    UC->>DB: Bloquea la planilla
    alt Hay líneas bloqueadas
        UC-->>S: DomainError LIQ-LINEAS-BLOQUEADAS
    else Sin bloqueos
        UC->>DB: UPDATE a ENVIADA_A_FINANZAS
    end
    F->>S: Exporta la planilla y paga por el banco
    opt Hay que corregir
        F->>S: Devuelve con motivo
        S->>UC: Devolver planilla
        UC->>DB: UPDATE a BORRADOR
    end
    F->>S: Confirma el pago
    S->>UC: Confirmar pago
    UC->>UC: Permiso planilla:pagar y estado ENVIADA_A_FINANZAS
    UC->>DB: UPDATE a PAGADA con la fecha de pago
    Note over DB: Desde aquí los triggers impiden cualquier cambio
```

### 5.6 UC-01: sesión y contexto de autorización

```mermaid
sequenceDiagram
    actor U as Usuario
    participant MW as Middleware
    participant SA as Supabase Auth
    participant S as Página o acción
    participant A as Autorización
    participant UoW as Unidad de trabajo
    participant DB as PostgreSQL

    U->>MW: Petición con la cookie de sesión
    MW->>SA: Refresca la sesión si venció
    SA-->>MW: Usuario de Auth
    MW->>S: Petición con el identificador de usuario
    S->>UoW: Abrir transacción
    UoW->>DB: set_config de app.usuario_id
    S->>A: Cargar el usuario, su perfil y su alcance
    A->>DB: Lee usuarios, perfil y unidades asignadas
    DB-->>A: ContextoUsuario
    alt Usuario inactivo
        A-->>S: DomainError AUT-USUARIO-INACTIVO
    else Activo
        S->>A: puede(usuario, permiso, recurso)
        A-->>S: Permitido o DomainError AUT-SIN-PERMISO o AUT-FUERA-DE-ALCANCE
    end
```

### 5.7 Acceso MCP: flujo lógico del core (TK-85, ADR 0025)

Esta entrega inicial es solo el core de aplicación: no hay endpoint MCP ni despliegue, y el cliente nunca declara la empresa ni los permisos. El flujo lógico, previo a reutilizar el caso de uso existente, es:

1. Se exige el **recurso único MCP** con su audiencia canónica fija, establecida vía el hook de Supabase; un token de otro recurso se rechaza (las pruebas locales del hook constan en los comentarios del TK-85 y no se afirma cumplimiento de RFC 8707).
2. El servidor resuelve el actor desde la conexión: empresa exacta y activa, usuario y membresía activos en esa empresa, conexión no revocada ni vencida. Sin membresía activa en esa empresa no hay operación, tampoco para el super admin (RN-MCP-01).
3. Con el doble factor activo del titular, se exige una **sesión verificada y vigente** (RN-AUT-22). Un PAT no equivale por sí solo a esa sesión: el mecanismo para probarla en un acceso no interactivo es un pendiente técnico y esta decisión no crea bypass alguno.
4. Se autoriza con la misma autorización de la web, acotada por la intersección entre los permisos actuales y los concedidos a la conexión; la escritura exige además concesión explícita de escritura, distinguida de la lectura aunque el permiso web sirva para escribir (RN-MCP-02). Recién entonces se ejecuta el caso de uso existente, con su alcance habitual.

## 6. Estados

Los diagramas de estado de `Falta`, `Sancion`, `SolicitudVacaciones` y `Planilla` están en `02-diseno-entidades.md` (secciones 6, 7 y 8).

## 7. Actividad: cálculo de una línea de planilla

```mermaid
flowchart TD
    A["Datos del empleado en el período"] --> B{"¿Tiene categoría y precio<br/>vigentes al primer día trabajado?"}
    B -->|No| X["Línea bloqueada"]
    B -->|Sí| C{"Modalidad"}
    C -->|Mensual| D["Remuneración bruta = importe mensual × días con actividad<br/>dividido por la base de días del mes"]
    C -->|Horaria| E{"¿Tiene horas cargadas?"}
    E -->|No| X
    E -->|Sí| F["Remuneración bruta = importe por hora × horas"]
    D --> G["Descuento por faltas que descuentan"]
    F --> H["Descuento por faltas = 0"]
    G --> I["Base de cálculo = remuneración bruta − descuento por faltas"]
    H --> I
    I --> J["Parte RD = base × porcentaje RD, redondeada<br/>Parte MT = base − parte RD"]
    J --> K["Aportes y contribuciones sobre la parte RD"]
    K --> L["Más los ajustes manuales, solo en la parte RD"]
    L --> M["Neto a pagar = parte RD − aportes + ajustes + parte MT<br/>Costo laboral = base + contribuciones + ajustes"]
    M --> N{"¿Falta algún dato de pago<br/>o hay faltas pendientes de revisión?"}
    N -->|Sí| X
    N -->|No| O{"¿Neto negativo, baja en el período<br/>o precio cambiado dentro del período?"}
    O -->|Sí| P["Línea con advertencia"]
    O -->|No| Q["Línea OK"]
```

Las fórmulas son las reglas RN-LIQ-09 a RN-LIQ-20.

## 8. Fichas de casos de uso clave

### UC-06: crear empleado

- **Precondición:** existe al menos una unidad de negocio y una categoría activas.
- **Flujo:** RRHH carga los datos personales, la fecha de ingreso, la unidad, la categoría y la forma de pago por defecto. El sistema genera el número de legajo, crea el empleado y sus dos asignaciones vigentes desde la fecha de ingreso.
- **Alternativos:** DNI duplicado (`EMP-DNI-DUPLICADO`). CUIT/CUIL duplicado (`EMP-CUIT-CUIL-DUPLICADO`). Fecha de ingreso futura: se admite hasta fin del mes en curso.
- **Postcondición:** el legajo existe con unidad y categoría vigentes.

### UC-08: registrar baja

- **Precondición:** el empleado no tiene baja.
- **Flujo:** RRHH indica la fecha de egreso y el motivo. El sistema cierra las asignaciones vigentes en esa fecha y calcula el saldo de vacaciones del período en curso.
- **Alternativos:** fecha anterior a la de ingreso (`EMP-BAJA-INVALIDA`).
- **Postcondición:** el empleado sigue en los listados con su historia, y aparece en la planilla de los períodos en que tuvo actividad.

### UC-11: cambiar el precio de una categoría

- **Precondición:** la categoría tiene un precio vigente.
- **Flujo:** sección 5.1.
- **Alternativos:** la fecha no es día 1 (`CAT-FECHA-NO-PRIMER-DIA`). La fecha no es posterior al inicio del precio vigente (`CAT-VIGENCIA-SOLAPADA`).
- **Avisos:** cambio retroactivo sobre un período pagado (solo cuentan las planillas `PAGADA`; `ENVIADA_A_FINANZAS` no es el cierre). El aviso no impide el alta. El sistema sugiere un ajuste manual en la próxima planilla.
- **Postcondición:** el historial tiene una fila más. Ninguna planilla existente cambia.

### UC-10: editar nombre y corregir el precio vigente de una categoría

- **Precondición:** la categoría existe. Para corregir importe o fecha, tiene un precio abierto.
- **Flujo:** RRHH corrige el nombre y, si corresponde, el importe y la fecha desde del precio vigente, precargados en el formulario. El sistema bloquea la categoría y guarda ambos cambios en una transacción. El código y la modalidad no cambian. El nombre y los demás datos de la categoría se editan por separado del precio: si el precio vigente está protegido, el nombre se guarda igual, sin tocarlo (RN-CAT-10).
- **Alternativos:** nombre vacío (`CAT-NOMBRE-VACIO`). Importe no positivo (`CAT-IMPORTE-INVALIDO`). La fecha no es día 1 (`CAT-FECHA-NO-PRIMER-DIA`). La fecha se solapa con el precio cerrado anterior (`CAT-VIGENCIA-SOLAPADA`). El precio ya lo usó una línea de planilla —en cualquier estado, incluido borrador— (`CAT-PRECIO-EN-USO`, RN-CAT-07): la pantalla lo indica como protegido, deshabilita su corrección y ofrece agregar un nuevo precio (UC-11) en la misma categoría desde el historial.
- **Postcondición:** el precio sigue siendo el mismo registro, con los datos corregidos; ningún precio cerrado se modificó.

### UC-30: generar o recalcular la planilla

- **Precondición:** el período tiene planilla en `BORRADOR`, o no tiene planilla.
- **Flujo:** sección 5.4.
- **Alternativos:** ya existe una planilla enviada o pagada para ese período (`LIQ-PERIODO-DUPLICADO`).
- **Postcondición:** cada línea apunta a la versión del precio usada (`categoria_precio_id`) y guarda una copia de todos los datos del cálculo.

### UC-34: confirmar pago

- **Precondición:** la planilla está en `ENVIADA_A_FINANZAS`.
- **Flujo:** Finanzas indica la fecha de pago. El sistema pasa la planilla a `PAGADA`.
- **Alternativos:** la planilla no está enviada (`LIQ-TRANSICION-INVALIDA`).
- **Postcondición:** la planilla es inmutable y sus líneas pasan a formar el historial de pagos del empleado y la fuente de los indicadores de sueldos.

## 9. Navegación

| Ruta | Casos de uso |
|---|---|
| `/login` | UC-01 |
| `/login/verificar` | UC-66, UC-67 (sesión pendiente de doble factor) |
| `/miperfil/seguridad` | UC-65, UC-68, UC-69, UC-70 (propio; el super admin usa `/plataforma/seguridad`) |
| `/plataforma/seguridad` | UC-65, UC-68, UC-69, UC-70 (propio, solo super admin) |
| `/empresas` | UC-55, UC-58 (elección de empresa activa e invitaciones pendientes; fuera del layout de empresa) |
| `/plataforma`, `/plataforma/empresas`, `/plataforma/empresas/nueva` | UC-53, UC-56, UC-57 (solo super admin) |
| `/plataforma/usuarios` y `/plataforma/usuarios/[empresa]/[id]/editar` | UC-61 a UC-64, UC-72 (solo super admin) |
| `/administracion/usuarios`, `/administracion/usuarios/nuevo` y `/administracion/usuarios/[id]/editar` | UC-02, UC-03, UC-04, UC-15, UC-71 |
| `/administracion/empresa` | UC-40 |
| `/administracion/unidades`, `/administracion/unidades/nueva` y `/administracion/unidades/[id]/editar` | UC-05 |
| `/personal/empleados`, `/personal/empleados/[id]`, `/personal/empleados/nuevo`, `/personal/empleados/[id]/editar`, `/personal/empleados/[id]/horario` y `/personal/empleados/[id]/baja` | UC-06, UC-07, UC-08, UC-09, UC-12, UC-13, UC-14, UC-41 |
| `/personal/categorias`, `/personal/categorias/[id]`, `/personal/categorias/nueva` y `/personal/categorias/[id]/editar` | UC-10, UC-11, UC-45 (presentismo de la categoría) |
| `/personal/categorias/[id]/horas-extra` | UC-73 |
| `/personal/categorias/[id]/franja-nocturna` | UC-77 |
| `/liquidacion/feriados` | UC-75, UC-76, UC-102 |
| `/personal/empleados/[id]/entregas/nueva` y pestaña «Entregas y equipos» del legajo | UC-49, UC-50, UC-51 |
| `/equipos/depositos`, `/equipos/depositos/nueva` y `/equipos/depositos/[id]/editar` | UC-47, UC-51 |
| `/equipos/movimientos` y `/equipos/movimientos/nuevo` | UC-48, UC-51 |
| `/equipos/articulos`, `/equipos/articulos/nuevo`, `/equipos/articulos/[id]/editar` y `/equipos/articulos/equipos/nuevo` | UC-47, UC-51 |
| `/equipos/renovaciones` | UC-52 |
| `/personal/empleados/[id]/entregas/[lineaId]/devolucion` | UC-50 |
| `/disciplina/faltas`, `/disciplina/faltas/[id]` y `/disciplina/faltas/nueva` | UC-17, UC-18, UC-19 |
| `/disciplina/sanciones` y `/disciplina/sanciones/nueva` | UC-20, UC-21 |
| `/disciplina/configuracion` | UC-16 |
| `/vacaciones/solicitudes` | UC-24, UC-25, UC-26, UC-44 (advertencia) |
| `/vacaciones/calendario` | UC-27 |
| `/vacaciones/configuracion` | UC-22, UC-23, UC-44 |
| `/liquidacion/planillas` y `/liquidacion/planillas/[periodo]` | UC-30, UC-31, UC-32, UC-33, UC-34, UC-35, UC-46, UC-74 |
| `/liquidacion/horas` | UC-29, UC-43 |
| `/liquidacion/horas-adicionales` | UC-42 |
| `/liquidacion/conceptos` | UC-28, UC-45, UC-101 |
| `/indicadores` | UC-36, UC-37 |
| `/indicadores/csv` | Descarga de UC-37, para Admin, RRHH y Finanzas según el permiso del bloque |
| `/miperfil/recibos` | UC-38 |
| `/miperfil` | UC-39 |

Cada ruta verifica el permiso en el servidor. El menú solo muestra las entradas permitidas para el perfil.
