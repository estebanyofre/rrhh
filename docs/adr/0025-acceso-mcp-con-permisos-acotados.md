# ADR 0025 · Acceso MCP: recurso único, audiencia fija y permisos acotados por conexión

**Estado:** aceptado. TK-85 fija las reglas de autorización para MCP. El piloto de lectura está disponible en la rama del ticket, sin despliegue productivo.

## Contexto

El acceso MCP (Model Context Protocol) debe reutilizar los casos de uso y la autorización existentes, sin abrir una vía paralela sobre sueldos y legajos. El sistema es multiempresa: una misma persona puede tener membresías en varias empresas con perfiles distintos, y la web trabaja con una sola empresa activa por sesión (ADR 0015). Por eso una conexión MCP no puede heredar una «empresa activa» ambigua ni una empresa declarada por el cliente.

El usuario confirmó cuatro decisiones: hay un **recurso único MCP** para todo el sistema, la **audiencia es canónica y fija** y se establece vía el **hook de Supabase**, un **PAT con escritura obliga expiración**, y **solo un ADMIN de la misma empresa gestiona las conexiones ajenas** de sus compañeros.

Las pruebas locales reales del hook constan en los comentarios del ticket TK-85. Este ADR no afirma cumplimiento de RFC 8707.

## Decisión

### Recurso y audiencia

- Existe un **único recurso MCP** para todo el sistema. No hay un recurso por empresa, por usuario ni por conexión, y no se inventa aquí su identificador concreto.
- La audiencia aceptada para MCP es una sola **audiencia canónica fija**, establecida vía el hook de Supabase al emitir el token. Un token sin esa audiencia exacta, o emitido para otro recurso, se rechaza antes de resolver el actor de negocio, leer o escribir datos.

### Actor, empresa exacta y vigencia (RN-MCP-01)

- Una conexión MCP queda vinculada, desde su concesión, a un **titular** y a una **empresa exacta**. No hay selector de empresa en la conexión ni cambio de empresa a mitad de camino: la empresa activa de la sesión web no cambia la de la conexión MCP, ni al revés.
- En cada operación el servidor resuelve el actor desde la credencial y la conexión vigentes, y revalida que: el usuario esté activo, su membresía esté activa en esa empresa exacta y la empresa no esté suspendida. El super admin sin membresía en esa empresa no opera datos de empresa por MCP, igual que en la web (RN-AUT-11, RN-AUT-12).
- Una conexión **revocada** o con el PAT/token **vencido** se rechaza antes de leer o escribir, aunque la sesión de la web siga abierta.
- Si el titular tiene el doble factor activo, la operación exige una **sesión con el doble factor verificada y vigente** según RN-AUT-22; una sesión pendiente no ejecuta operaciones MCP protegidas. Un PAT o una credencial MCP no equivalen por sí solos a una sesión verificada: esta decisión no crea ningún bypass de RN-AUT-22 y deja el mecanismo de prueba como pendiente técnico (ver «Pendientes técnicos»).

### Permisos efectivos (RN-MCP-02)

- Los permisos efectivos se calculan **en cada operación** como la **intersección** entre los permisos **actuales** del titular en la empresa exacta de la conexión —con su alcance por unidades o legajo propio— y los **permisos concedidos** a la conexión. Quitar un permiso al perfil o a la membresía surte efecto inmediato aunque la conexión lo tuviera concedido; la concesión nunca otorga un permiso que el perfil ya no tiene.
- Toda operación MCP se clasifica como de **lectura** o de **escritura** según el caso de uso que invoca, con independencia del permiso web que la habilite en la interfaz.
- La **escritura requiere concesión explícita de escritura** para esa operación. Tener en la web un permiso de escritura, o tener concedido ese permiso web, no habilita por sí solo a escribir por MCP.
- La **lectura se distingue de la escritura**: una lectura exige su concesión de lectura, y que un permiso web sirva en la web para escribir no convierte una concesión de lectura en escritura. Una conexión de solo lectura no escribe aunque los permisos concedidos incluyan un código que en la web también habilita escrituras.

### Gestión de conexiones y expiración (RN-MCP-03)

- Cada titular gestiona sus propias conexiones (crearlas y revocarlas) desde una sesión verificada.
- Las conexiones **ajenas** solo las gestiona un usuario con perfil **ADMIN en la misma empresa exacta** de la conexión. Tener `usuarios:administrar` en la web (por ejemplo, el perfil RRHH) no habilita a gestionar conexiones MCP ajenas, y el super admin de plataforma, sin membresía ADMIN en esa empresa, tampoco.
- Todo **PAT con escritura** debe crearse con **fecha de expiración (caducidad obligatoria)**: no se crea una conexión MCP de escritura respaldada por un PAT sin vencimiento.
- Esta decisión **no define una duración máxima** para los PAT, porque ninguna duración máxima fue acordada. El vencimiento elegido al crear la conexión queda registrado y, al llegar, la conexión deja de servir (RN-MCP-01).

### Alcance de esta entrega

- El piloto incorpora Streamable HTTP sin estado en `/mcp`, metadatos RFC 9728 y herramientas de lectura del calendario de feriados (UC-75), personal y horarios, horas y confirmaciones de feriados, y de disciplina y vacaciones definidas por los casos de uso vigentes. La conexión no usa cookies y se autentica en cada petición. El rango máximo por petición es de 366 días en calendario y de 92 días en vacaciones; las respuestas autenticadas no se almacenan en caché.
- Las escrituras acotadas exponen la carga, corrección y eliminación de días del calendario (UC-75), la carga de horas trabajadas y adicionales (UC-29/42), el registro y la revisión de faltas (UC-17/19), la cancelación de solicitudes de vacaciones (UC-26), el alta y la edición de empleados (UC-06/07), los cambios de unidad y categoría (UC-09/12) y la configuración y excepciones de horario (UC-41). Requieren concesión explícita de escritura, permiso vigente y clave de idempotencia; la reclamación, el negocio y la auditoría se confirman en la misma transacción. La solicitud, aprobación y rechazo de vacaciones calculan la advertencia de cobertura en la misma transacción; el correo de resolución se envía después del commit y no se reenvía en una repetición. La baja de empleado, el registro/anulación de sanciones y la confirmación de tramos trabajados en feriado usan una confirmación previa: MCP prepara una solicitud vigente por 30 minutos, RRHH/ADMIN la aprueba o rechaza en la web y recién entonces MCP puede ejecutarla con los mismos datos y objetivo. La justificación de falta por MCP solo se presenta sin archivo cuando el tipo guardado no exige certificado; si lo exige, devuelve un código explícito y la carga sigue por la web.
- `MCP_PUBLIC_URL` es la URL canónica terminada en `/mcp`, con HTTPS salvo loopback local, y debe coincidir con la audiencia configurada para OAuth en la base. Si falta esa configuración o la del emisor, la ruta y sus metadatos están deshabilitados. El hook no se activa al aplicar las migraciones.
- El piloto aplica un límite técnico de 120 peticiones admitidas por conexión cada 60 segundos. Las consultas ejecutadas quedan auditadas sin parámetros ni contenido. En **Mi perfil → Seguridad → Conexiones MCP**, el titular puede gestionar sus conexiones; emitir o rotar la clave piloto exige el permiso de feriados, mientras que revocar una propia no lo requiere.

## Opciones consideradas

- **Un recurso y una audiencia por empresa.** Descartada por la decisión confirmada: recurso único MCP y audiencia canónica fija para todo el sistema.
- **Permisos congelados al crear el PAT.** Descartada: un permiso concedido que el perfil pierde debe dejar de servir de inmediato; por eso los permisos efectivos son la intersección con los actuales en cada operación.
- **El permiso web de escritura habilita la escritura MCP.** Descartada: la escritura MCP exige concesión explícita; el código del permiso web no convierte una lectura en escritura.
- **PAT de escritura sin vencimiento.** Descartada: la escritura con PAT obliga expiración. Acordar una duración máxima queda pendiente y no se inventa aquí.
- **Gestionar conexiones ajenas con `usuarios:administrar`.** Descartada: solo un ADMIN de la misma empresa gestiona las conexiones de otros en esa empresa.
- **Tratar al PAT como sesión verificada del doble factor.** Descartada sin mecanismo probado: un PAT no es una sesión de Supabase Auth, no tiene `aal` ni `session_id`, y equipararlo eludiría RN-AUT-22. Queda como pendiente técnico.

## Pendientes técnicos

- **Integración de la prueba de origen.** La base emite evidencia solo a partir de la sesión web vigente y verificada del titular y comprueba sus anclas al renovar OAuth. El adaptador aún debe registrar la evidencia al autorizar o emitir, y verificarla en cada llamada junto con la vigencia de la credencial.
- **Resto de escrituras y despliegue.** Faltan la confirmación de tramos de feriado y la justificación con certificado, la operación y la verificación del flujo completo antes de habilitar el hook o publicar el endpoint en producción.
- **Evidencia del hook.** Las pruebas locales reales del hook constan en los comentarios del ticket TK-85; este ADR registra la decisión y no afirma cumplimiento de RFC 8707 ni resultados de entornos que no son el local.
- **Duración máxima de los PAT.** No acordada: solo se impone la caducidad obligatoria cuando el PAT concede escritura.
- **Mapa por operación.** La clasificación lectura/escritura y la concesión explícita se definen por caso de uso al exponer cada operación; no se publica aquí un catálogo de herramientas MCP.

## Consecuencias

- RN-MCP-01, RN-MCP-02 y RN-MCP-03 quedan en `docs/02-diseno-entidades.md` (sección 3), y la autenticación y la autorización MCP se resumen en `docs/01-arquitectura.md` (secciones 11 y 12). El flujo lógico, sin actor ni caso de uso nuevos, queda en `docs/04-uml.md` (secciones 1, 3 y 5), porque MCP reutiliza los casos de uso existentes.
- RN-AUT-22 se preserva sin cambios: una sesión pendiente del doble factor tampoco ejecuta operaciones MCP protegidas, y ningún mecanismo de esta decisión la da por verificada.
- Al vencer o revocar una conexión, el acceso MCP a esa empresa cesa sin cerrar la sesión web del titular. Cerrar sesión en la web cierra solo esa sesión en Supabase; no revoca conexiones MCP ni sustituye su vencimiento o revocación explícita. Aprobar la conexión requiere una sesión verificada, pero conservarla no exige mantener abierta esa sesión web.
