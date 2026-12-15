# Diseño de entidades

Modelo de dominio del sistema, contexto por contexto. El vocabulario es el de [`GLOSSARY.md`](../GLOSSARY.md).

## 1. Cómo leer este documento

- **Agregado:** un conjunto de entidades que se carga y se guarda junto, y que protege sus reglas como una unidad.
- **Regla de negocio (`RN-`):** cada una tiene un código, dice dónde se hace cumplir y tiene al menos un test con ese código.
- **Se hace cumplir en:** `Dominio` (entidades, sin base de datos), `Caso de uso` (aplicación, en una transacción) y `Base` (restricciones y triggers de PostgreSQL). Las reglas importantes se cumplen en más de un lugar.
- **Puerto:** interfaz de repositorio. La implementación vive en `infrastructure`.
- No hay bus de eventos en esta versión. La coordinación entre agregados ocurre dentro del caso de uso.

## 2. Piezas compartidas

```mermaid
classDiagram
    class Dinero {
        +number centavos
        +string moneda
        +sumar(otro) Dinero
        +restar(otro) Dinero
        +aplicarTasa(tasa) Dinero
    }
    class Tasa {
        +number milesimas
    }
    class Fecha {
        +string iso
        +esAnteriorA(otra) boolean
        +esPosteriorA(otra) boolean
    }
    class Vigencia {
        +Fecha desde
        +Fecha hasta
        +contiene(fecha) boolean
        +estaVigenteEn(fecha) boolean
        +solapa(otra) boolean
    }
    class DomainError {
        +string codigo
        +Record parametros
    }
    Vigencia --> Fecha
    Dinero ..> Tasa
```

| Pieza | Qué es | Reglas |
|---|---|---|
| `Dinero` | Entero en centavos más moneda. Inmutable. | Redondea half-up. Nunca usa coma flotante. |
| `Tasa` | Entero en milésimas de punto porcentual. 11 % es `11000`. | Va de 0 a 100000. |
| `Fecha` | Fecha calendario ISO `YYYY-MM-DD`, sin hora ni zona. En la interfaz se muestra y se ingresa como `DD/MM/YYYY`. | Toda la aritmética (días entre fechas, años cumplidos, fin de mes) son funciones puras de `domain/shared/Fecha.ts`. La conversión a `DD/MM/YYYY` es solo de presentación y no entra al dominio. |
| `Vigencia` | Fecha desde y fecha hasta, incluidas ambas. `hasta` nulo significa vigente. | Nunca se modifica un extremo ya cerrado. |
| `DomainError` | Error de regla de negocio. | Lleva código estable y parámetros para el mensaje. |
| Identificadores | `EmpleadoId`, `CategoriaId`, etc. | Son tipos distintos; no se mezclan. |

## 3. Identidad y acceso

### Modelo

```mermaid
classDiagram
    class Usuario {
        +UUID id
        +string apellido
        +string nombres
        +string email
        +boolean activo
        +boolean esSuperAdmin
    }
    class Membresia {
        +EmpresaId empresa
        +UsuarioId usuario
        +PerfilId perfil
        +boolean activo
        +Estado estado
        +Set unidadesAlcance
        +tieneAlcanceGlobal() boolean
        +puedeAccederA(unidadId) boolean
    }
    class Perfil {
        +string codigo
        +boolean esSistema
        +Set permisos
        +permite(codigoPermiso) boolean
    }
    class Permiso {
        +string codigo
        +string modulo
    }
    Usuario "1" --> "*" Membresia : pertenece
    Membresia "1" --> "1" Perfil
    Perfil "1" *-- "*" Permiso
    UnidadNegocio "1" <-- "*" Membresia : alcance
    class ConexionMcp {
        +UsuarioId titular
        +EmpresaId empresa
        +Set permisosConcedidos
        +boolean escrituraExplicita
        +string vencimiento
        +boolean revocada
    }
    Usuario "1" --> "*" ConexionMcp : titular
    Empresa "1" --> "*" ConexionMcp : empresa exacta
```

`Usuario` es la identidad global (cuenta de Auth); la autorización vive en la **membresía** de cada empresa (`empresa_usuarios`), con su perfil y alcance. `Perfil` y `Permiso` son catálogos: el código de los permisos es código fuente; la lista de permisos de cada perfil es un dato que ADMIN ajusta. El super admin es una cuenta de plataforma (`es_super_admin`): no tiene membresías ni empresa activa (ver ADR 0015; el alcance sobre usuarios y membresías de todas las empresas, sin datos de negocio, está en el ADR 0016).

Una **conexión MCP** (TK-85, ADR 0025) es el vínculo que el core de aplicación resuelve en el servidor entre un titular, una **empresa exacta** y un conjunto de permisos concedidos, con indicación expresa de si concede escritura, su vencimiento cuando corresponde y su estado de revocación. Es un concepto de esta sección y no una tabla definida: esta entrega inicial es solo el core de aplicación, sin endpoint, despliegue ni esquema documentados.

### Reglas

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-AUT-01 | El correo del usuario es único en todo el sistema. El perfil y el alcance viven en la membresía de cada empresa, no en el usuario. | Base |
| RN-AUT-02 | Un usuario inactivo no puede ejecutar ninguna operación, aunque tenga una sesión abierta. Una membresía inactiva corta el acceso solo a esa empresa. | Caso de uso, Base |
| RN-AUT-03 | Toda operación exige un permiso. Sin permiso se rechaza antes de leer o escribir nada. | Caso de uso |
| RN-AUT-04 | El recurso debe estar en el alcance del usuario **en la empresa activa**: toda la empresa, las unidades asignadas en esa membresía o el propio legajo en esa empresa. Un recurso de otra empresa está siempre fuera de alcance. | Caso de uso, Base |
| RN-AUT-05 | Una membresía con perfil `JEFE_UNIDAD` tiene al menos una unidad asignada de esa empresa. | Caso de uso |
| RN-AUT-06 | RRHH solo puede asignar los perfiles `EMPLEADO` y `JEFE_UNIDAD` en su empresa. ADMIN de la empresa, cualquiera de esa empresa. | Caso de uso |
| RN-AUT-07 | Los perfiles del sistema no se borran ni se cambian de código. Sus permisos sí se ajustan. | Caso de uso, Base |
| RN-AUT-08 | Un usuario vinculado a un legajo accede a sus propios datos de esa empresa con los permisos de `EMPLEADO`. | Caso de uso, Base |
| RN-AUT-09 | Un legajo se vincula a lo sumo a un usuario, dentro de su empresa. | Base |
| RN-AUT-10 (TK-39) | Un usuario tiene a lo sumo una membresía por empresa y puede tener varias, con perfil y alcance distintos en cada una. | Base, Caso de uso |
| RN-AUT-11 (TK-39, ampliado TK-43) | El super admin no tiene membresías ni empresa activa: puede crear empresas, invitar a su primer administrador, suspenderlas/reactivarlas, ver estadísticas agregadas y administrar los usuarios y las membresías de todas las empresas (ver, activar o desactivar, cambiar perfil y unidades, editar nombre y apellido, cancelar invitaciones pendientes y generar enlaces de recuperación, UC-61 a UC-64; ADR 0016). Nunca opera sobre otra cuenta de super admin. Nunca lee ni carga datos de negocio de una empresa (legajos, sueldos, faltas, vacaciones, planillas). | Base, Caso de uso |
| RN-AUT-12 (TK-39) | Sin empresa activa no hay permisos de empresa (`AUT-SIN-EMPRESA`), ni siquiera para el super admin. Una sesión trabaja sobre una sola empresa por vez. | Caso de uso, Base |
| RN-AUT-13 (TK-39) | Invitar a un usuario que ya existe crea una membresía `PENDIENTE`; sin su aceptación no hay acceso a esa empresa. Rechazarla no crea acceso ni cuenta nueva. | Caso de uso, Base |
| RN-AUT-14 (TK-39) | Una empresa suspendida no admite sesiones de trabajo sobre ella: el contexto de esa empresa deja de armarse en la siguiente petición, sin borrar sus datos. | Caso de uso, Base |
| RN-AUT-15 (TK-41, ampliado TK-43) | La contraseña es única por usuario en todo el sistema, no por empresa. Un enlace de restablecimiento la cambia globalmente, pero no activa membresías, no acepta invitaciones pendientes ni concede acceso. Solo un ADMIN o RRHH con `usuarios:administrar` en una empresa donde el objetivo es miembro (UC-60), o el super admin para cualquier usuario con al menos una membresía (UC-64), puede generar el enlace para esa persona; el correo del objetivo lo resuelve la base desde su id, nunca desde el formulario. Un objetivo super admin nunca resuelve correo. | Caso de uso, Base |
| RN-AUT-16 (TK-41) | Pedir el restablecimiento por correo (UC-59) nunca revela si el correo existe, si la cuenta está activa o si se superó el límite de envíos: la respuesta visible es siempre la misma. | Caso de uso |
| RN-AUT-17 (TK-56) | El doble factor con app autenticadora es **opcional**: cada usuario decide activarlo (UC-65). Sin factor activo no se pide ningún código y la sesión no queda pendiente. | Caso de uso, Base |
| RN-AUT-18 (TK-56) | Al activarlo se muestran **10 códigos de respaldo**, de un solo uso, una sola vez. Se guardan solo como hash; ninguno vuelve a mostrarse. Regenerarlos (UC-68) reemplaza a los anteriores. | Base |
| RN-AUT-19 (TK-56) | Un **dispositivo recordado** evita pedir el código por **30 días** desde que se lo marcó; vencido o revocado, se vuelve a pedir. El token vive en una cookie segura y en la base solo queda su hash; se puede revocar (UC-69). | Base |
| RN-AUT-20 (TK-56) | **Desactivar** el doble factor (UC-70) exige una sesión verificada. Una sesión pendiente no puede desactivarlo ni cambiar la configuración de seguridad. | Caso de uso |
| RN-AUT-21 (TK-56) | Desactivar el doble factor o restablecer el de otro usuario (UC-71/UC-72) **revoca todos los dispositivos recordados y las sesiones verificadas** del usuario, y descarta sus códigos de respaldo. Cambiar la contraseña por recuperación (UC-59/UC-60/UC-64) revoca dispositivos y sesiones verificadas, pero conserva los códigos de respaldo: son el secreto que la persona guarda fuera del sistema y el factor sigue activo tras recuperar la clave. | Caso de uso, Base |
| RN-AUT-22 (TK-56) | Con doble factor activo, la sesión está **verificada** solo si se presentó el código de la app, si este dispositivo está recordado y vigente, o si se usó un código de respaldo. Mientras está **pendiente**, solo puede completar la verificación (UC-66/UC-67) o cerrar sesión; todo otro caso de uso la rechaza antes de leer o escribir datos. | Caso de uso |
| RN-MCP-01 (TK-85, ADR 0025) | Toda operación MCP exige un actor resuelto en el servidor para el **recurso único MCP** con su **audiencia canónica fija** vía el hook de Supabase (un token de otro recurso se rechaza), vinculado a una conexión vigente de una **empresa exacta y activa**: usuario activo, membresía activa en esa empresa y empresa no suspendida, sin que la empresa activa de la web cambie la de la conexión. Una conexión **revocada** o vencida se rechaza antes de leer o escribir. Si el titular tiene el doble factor activo, exige además una **sesión con el doble factor verificada y vigente** (RN-AUT-22); un PAT o una credencial MCP no equivalen por sí solos a una sesión verificada, sin bypass alguno (pendiente técnico en el ADR 0025). | Caso de uso |
| RN-MCP-02 (TK-85, ADR 0025) | Los permisos efectivos son, en cada operación, la **intersección** de los permisos **actuales** del titular en la empresa exacta de la conexión —con su alcance— con los **permisos concedidos** a la conexión: la concesión nunca otorga un permiso que el perfil ya no tiene. La lectura exige concesión de lectura y la **escritura, concesión explícita de escritura** para la operación, clasificada según el caso de uso invocado; un permiso que en la web sirve para escribir no habilita escritura MCP por sí mismo, y una concesión de lectura no se convierte en escritura aunque use ese permiso web. | Caso de uso |
| RN-MCP-03 (TK-85, ADR 0025) | Un **PAT de escritura** solo se crea con **fecha de expiración (caducidad obligatoria)**; esta decisión no fija una duración máxima, porque ninguna fue acordada. Cada titular gestiona sus conexiones y **solo un ADMIN de la misma empresa exacta** gestiona las conexiones ajenas de esa empresa (ni RRHH con `usuarios:administrar` ni el super admin sin esa membresía). | Caso de uso |

**Alcance MCP (TK-85, ADR 0025).** Las reglas RN-MCP-01 a RN-MCP-03 se aplican en el core de aplicación sobre los casos de uso existentes, que conservan su permiso y su alcance. Esta entrega inicial no agrega un caso de uso nuevo ni un endpoint: sin endpoint, transporte ni despliegue, y con el mecanismo de prueba de la sesión verificada para el acceso no interactivo como pendiente técnico, ningún acceso MCP queda expuesto por esta decisión.

### Operaciones del módulo

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Invitar usuario y asignar perfil | UC-02 | `usuarios:administrar` | Correo nuevo: crea el usuario en Auth y su membresía `ACTIVA` en la empresa activa. Correo existente: membresía `PENDIENTE` (UC-58), sin recrear la cuenta. `AUT-PERMISO-INSUFICIENTE`, `USR-YA-ES-MIEMBRO`, `USR-SUPERADMIN-NO-INVITABLE` |
| Modificar perfil y alcance | UC-03 | `usuarios:administrar` | Solo la membresía de la empresa activa. Un jefe queda siempre con al menos una unidad. `USR-JEFE-SIN-UNIDAD`, `USR-NO-MIEMBRO` |
| Activar o desactivar acceso a la empresa | UC-04 | `usuarios:administrar` | Desactiva la **membresía** (no borra la cuenta global ni sus datos). `USR-NO-MIEMBRO` |
| Invitar un empleado a la autogestión | UC-15 | `usuarios:administrar` | Vincula el usuario al legajo **de la empresa activa**. `USR-LEGAJO-YA-VINCULADO` |
| Crear empresa e invitar al primer administrador | UC-53 | Plataforma (super admin) | La empresa nace con sus catálogos; el primer ADMIN es nuevo (Auth) o existente (`PENDIENTE`). `PLT-NOMBRE-VACIO`, `PLT-PRIMER-ADMIN-YA-MIEMBRO` |
| Invitar a un usuario existente a una empresa | UC-54 | `usuarios:administrar` | Membresía `PENDIENTE` con el perfil elegido; no recrea la cuenta ni la expone desde otras empresas. `USR-YA-ES-MIEMBRO` |
| Elegir o cambiar la empresa activa | UC-55 | Membresía `ACTIVA` en la empresa | Una sola empresa activa por sesión; el cambio no lleva datos de la anterior. `AUT-SIN-MEMBRESIA` |
| Suspender o reactivar una empresa | UC-56 | Plataforma (super admin) | Suspendida no admite sesiones de trabajo; sus datos quedan intactos. |
| Ver estadísticas de plataforma | UC-57 | Plataforma (super admin) | Conteos por empresa (usuarios activos, empleados, último acceso). Sin datos de negocio ni personas. |
| Aceptar o rechazar una invitación a una empresa | UC-58 | Usuario invitado | `PENDIENTE → ACTIVA` o `→ RECHAZADA`, con el perfil y alcance que cargó quien invitó. |
| Solicitar el restablecimiento de la contraseña por correo | UC-59 | Sin sesión | Un enlace de un solo uso llega al correo declarado y abre `/auth/aceptar?type=recovery` para crear la contraseña nueva. La respuesta visible es genérica aunque el correo no exista o supere el límite de envíos (RN-AUT-16). |
| Generar un enlace de restablecimiento para un usuario | UC-60 | `usuarios:administrar` (ADMIN, RRHH) | Solo para miembros de la empresa activa, de cualquier estado o actividad (RN-AUT-15): el correo lo resuelve la base. El enlace se muestra una sola vez a quien lo generó. `AUT-SIN-PERMISO`, `AUT-SIN-EMPRESA`, `USR-NO-MIEMBRO` |
| Listar usuarios de todas las empresas | UC-61 | Plataforma (super admin) | Una fila por usuario y empresa (nombre, correo, empresa, perfil, unidades, activo, estado, último acceso), con filtro por empresa. Sin datos de negocio. `AUT-SIN-PERMISO` |
| Modificar una membresía (estado, perfil y unidades) | UC-62 | Plataforma (super admin) | Activa o desactiva la membresía de una empresa y cambia su perfil y sus unidades, que deben ser de esa empresa; un jefe queda siempre con al menos una unidad. Cancelar una invitación pendiente usa la misma pantalla y devuelve `USR-SIN-INVITACION` si ya no está pendiente. `AUT-SIN-PERMISO`, `USR-NO-MIEMBRO`, `USR-JEFE-SIN-UNIDAD`, `AUT-FUERA-DE-ALCANCE`, `USR-SIN-INVITACION` |
| Editar nombre y apellido de un usuario | UC-63 | Plataforma (super admin) | Identidad global: se ven los cambios en todas las empresas. El correo no se modifica. Nunca sobre una cuenta de super admin. `AUT-SIN-PERMISO`, `USR-NOMBRE-VACIO` |
| Generar un enlace de recuperación como super admin | UC-64 | Plataforma (super admin) | Para cualquier usuario con al menos una membresía, de cualquier estado o actividad (RN-AUT-15): el correo lo resuelve la base. El enlace se muestra una sola vez a quien lo generó. `AUT-SIN-PERMISO`, `USR-NO-MIEMBRO` |
| Activar el doble factor | UC-65 | Usuario con sesión iniciada (propio) | En Seguridad: la app muestra el QR y el secreto para cargarlo a mano, y el alta se confirma con el primer código; recién ahí el factor queda activo y se muestran los 10 códigos de respaldo una sola vez (RN-AUT-17, RN-AUT-18). `DFA-CODIGO-INVALIDO`, `AUT-YA-ACTIVO` |
| Verificar el código al iniciar sesión | UC-66 | Usuario con sesión pendiente (propio) | Con el código de seis dígitos de la app; si se marca «Recordar este dispositivo por 30 días», el dispositivo queda recordado (RN-AUT-19, RN-AUT-22). `DFA-CODIGO-INVALIDO` |
| Usar un código de respaldo | UC-67 | Usuario con sesión pendiente (propio) | Un código de respaldo sin usar verifica la sesión una sola vez y se sugiere volver a configurar la app; si se marca recordar el dispositivo, también queda recordado (RN-AUT-18, RN-AUT-22). `DFA-CODIGO-INVALIDO` |
| Regenerar los códigos de respaldo | UC-68 | Usuario con sesión verificada (propio) | Muestra 10 códigos nuevos una sola vez y reemplaza a los anteriores, que dejan de servir (RN-AUT-18). `AUT-SESION-PENDIENTE` |
| Listar y revocar dispositivos recordados | UC-69 | Usuario con sesión verificada (propio) | Lista los dispositivos recordados propios (nombre, creación, vencimiento y último uso) y revoca el elegido, que vuelve a pedir el código incluso dentro de los 30 días (RN-AUT-19). `AUT-SESION-PENDIENTE`, `DFA-DISPOSITIVO-NO-ENCONTRADO` |
| Desactivar el doble factor | UC-70 | Usuario con sesión verificada (propio) | Quita el factor, descarta los códigos de respaldo y revoca dispositivos y sesiones verificadas (RN-AUT-20, RN-AUT-21). `AUT-SESION-PENDIENTE` |
| Restablecer el doble factor de un usuario de su empresa | UC-71 | `usuarios:administrar` (ADMIN, RRHH) | Mismo alcance que UC-60: solo para miembros de la empresa activa. Quita el factor de la otra persona y revoca sus dispositivos, sesiones verificadas y códigos de respaldo; queda auditado (RN-AUT-21). `AUT-SIN-PERMISO`, `AUT-SIN-EMPRESA`, `USR-NO-MIEMBRO` |
| Restablecer el doble factor como super admin | UC-72 | Plataforma (super admin) | Mismo alcance que UC-64: para cualquier usuario con al menos una membresía, nunca sobre otra cuenta de super admin. Quita el factor y revoca dispositivos, sesiones verificadas y códigos de respaldo; queda auditado (RN-AUT-21). `AUT-SIN-PERMISO`, `USR-NO-MIEMBRO` |

### Puerto

```ts
interface UsuarioRepository {
  guardar(usuario: Usuario): Promise<void>;
  porId(id: UsuarioId): Promise<Usuario | null>;
  porEmail(email: string): Promise<Usuario | null>;
}
```

El doble factor (UC-65 a UC-72) usa el puerto `DobleFactor` de `application/shared` sobre el proveedor de identidad (enrolar, verificar un código, listar factores, desenrolar y eliminar los factores de otra persona para el restablecimiento), más un registro propio para los códigos de respaldo, los dispositivos recordados y las sesiones verificadas, que nunca guarda códigos ni tokens en claro (RN-AUT-18, RN-AUT-19).

El acceso MCP (TK-85, ADR 0025) no define un puerto nuevo en esta entrega inicial: el core recibe un actor MCP ya resuelto en el servidor —empresa exacta de la conexión, permisos concedidos, escritura explícita, vigencia, revocación y estado de la sesión verificada— y lo somete a la misma autorización que la web. El cliente MCP nunca declara la empresa ni los permisos que pretende ejercer.

## 4. Organización

### Modelo

```mermaid
classDiagram
    class Empresa {
        +EmpresaId id
        +string nombre
        +string razonSocial
        +string cuit
        +string nombreFantasia
        +string logoPath
        +number baseDiasMes
        +number umbralGrupoKpi
        +number umbralSancionesRiesgo
    }
    class UnidadNegocio {
        +UnidadNegocioId id
        +EmpresaId empresa
        +string codigo
        +string nombre
        +boolean activa
    }
    Empresa "1" *-- "1..*" UnidadNegocio
```

Hay varias `Empresa` (TK-39, ADR 0015). Sus parámetros son datos, no constantes en código. Una empresa suspendida (`activa = false`) no admite sesiones de trabajo, pero conserva todo su historial. El alta la hace el super admin (UC-53), no el ADMIN de una empresa.

### Reglas

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-ORG-01 | El código de una unidad de negocio es único dentro de la empresa y no cambia. | Base |
| RN-ORG-02 | Una unidad de negocio no se borra: se desactiva. | Base (sin `DELETE`) |
| RN-ORG-03 | No se desactiva una unidad con empleados con asignación vigente. | Caso de uso |
| RN-ORG-04 | `baseDiasMes` es un entero entre 28 y 31. Por defecto, 30. | Base |
| RN-ORG-05 | `umbralGrupoKpi` va de 1 a 100 (por defecto 3) y `umbralSancionesRiesgo` de 1 a 100 (por defecto 3). | Base |
| RN-ORG-06 | La empresa tiene nombre; no se da de alta ni se edita sin él. | Caso de uso |
| RN-ORG-07 | Si se carga, el CUIT son once dígitos. | Caso de uso y base |
| RN-ORG-08 (reemplazada por TK-39) | Hay muchas empresas. El alta solo la hace el super admin con `private.registrar_empresa_de_plataforma`; una empresa nace con sus formas de pago, recargos y escala de antigüedad iniciales (TK-46, ADR 0017). | Base, Caso de uso |
| RN-ORG-09 (TK-39) | El super admin puede suspender y reactivar una empresa. Suspenderla no borra nada y no la mezcla con otras. | Caso de uso, Base |

### Operaciones del módulo

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Gestionar unidades de negocio | UC-05 | `organizacion:administrar` | Solo de la empresa activa. `ORG-CODIGO-DUPLICADO`, `ORG-UNIDAD-CON-EMPLEADOS` |
| Configurar la empresa | UC-40 | `organizacion:administrar` | Solo la **empresa activa** (datos comerciales, logo y umbrales). `ORG-EMPRESA-NOMBRE-VACIO`, `ORG-EMPRESA-CUIT-INVALIDO`, `ORG-EMPRESA-LOGO-INVALIDO` |

## 5. Personal y categorías

### Modelo

```mermaid
classDiagram
    class Empleado {
        +EmpleadoId id
        +string legajo
        +string apellido
        +string nombres
        +Dni dni
        +Fecha fechaIngreso
        +Fecha fechaEgreso
        +FormaPagoId formaPagoDefault
        +Lista asignacionesUnidad
        +Lista asignacionesCategoria
        +Lista documentos
        +estaActivoEn(fecha) boolean
        +asignacionUnidadVigenteEn(fecha) AsignacionUnidad
        +asignacionCategoriaVigenteEn(fecha) AsignacionCategoria
        +cambiarUnidad(unidad, desde, motivo) void
        +cambiarCategoria(categoria, desde, motivo) void
        +registrarBaja(fecha) void
        +antiguedadEn(fecha) number
    }
    class AsignacionUnidad {
        +UnidadNegocioId unidad
        +Vigencia vigencia
        +string motivo
    }
    class AsignacionCategoria {
        +CategoriaId categoria
        +Vigencia vigencia
        +string motivo
    }
    class Documento {
        +string titulo
        +string storagePath
    }
    class Categoria {
        +CategoriaId id
        +EmpresaId empresa
        +string codigo
        +string nombre
        +Modalidad modalidad
        +boolean activa
        +Lista precios
        +precioVigenteEn(fecha) PrecioCategoria
        +nuevoPrecio(importe, desde, motivo) void
    }
    class PrecioCategoria {
        +PrecioCategoriaId id
        +Dinero importe
        +Vigencia vigencia
        +string motivo
    }
    Empleado "1" *-- "1..*" AsignacionUnidad
    Empleado "1" *-- "1..*" AsignacionCategoria
    Empleado "1" *-- "*" Documento
    Categoria "1" *-- "1..*" PrecioCategoria
    AsignacionCategoria --> Categoria
    AsignacionUnidad --> UnidadNegocio
```

Dos agregados:

- **`Empleado`** es el legajo. Contiene sus datos, sus asignaciones de unidad y de categoría y sus documentos.
- **`Categoria`** contiene su lista de precios con vigencia, que es el historial de cambios de importe.

### Reglas del legajo

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-EMP-01 | Al crear un empleado se indican unidad de negocio y categoría. Ambas quedan vigentes desde la fecha de ingreso. | Caso de uso |
| RN-EMP-02 | El DNI es único **dentro de la empresa**. Una persona tiene un solo legajo por empresa, se la pague de una o de dos formas; puede tener otro legajo en otra empresa. | Base |
| RN-EMP-03 | El número de legajo es único dentro de la empresa y no cambia. | Base |
| RN-EMP-04 | La fecha de egreso, si existe, es posterior a la de ingreso. | Dominio, Base |
| RN-EMP-05 | Un empleado pertenece en cada momento a una sola unidad de negocio y a una sola categoría. | Dominio, Base |
| RN-EMP-06 | Las asignaciones no se solapan y nunca se pisan. Cambiar de unidad o de categoría cierra la vigencia anterior el día anterior y abre una nueva. | Dominio, Base |
| RN-EMP-07 | Una nueva asignación empieza como mínimo el día siguiente al inicio de la que cierra. | Dominio |
| RN-EMP-08 | Registrar la baja cierra las asignaciones vigentes en la fecha de egreso. | Dominio |
| RN-EMP-09 | Un empleado nunca se borra. Se le registra la baja y su historia queda. | Base (sin `DELETE`) |
| RN-EMP-10 | DNI tiene 8 dígitos; el CUIT/CUIL, si se completa, 11; CBU, si se completa, 22. | Dominio, Base |
| RN-EMP-11 | Cambiar la forma de pago por defecto no altera planillas ya generadas. | Caso de uso |
| RN-EMP-12 | Con baja registrada, el empleado no recibe nuevas faltas ni sanciones con fecha posterior al egreso. | Caso de uso |
| RN-EMP-13 | Los adjuntos del legajo nuevos e históricos son sensibles mientras estén pendientes de clasificación. Solo ADMIN y RRHH de la empresa activa con `personal:escribir` pueden clasificarlos o corregir su clasificación. El titular solo puede listar y descargar documentos propios clasificados como no sensibles. Se auditan las clasificaciones efectivas y las solicitudes de descarga autorizadas sin incluir el contenido. | Caso de uso, Base |

### Reglas de régimen laboral y establecimientos (TK-70)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LAB-01 | La asignación laboral de un legajo guarda régimen laboral, convenio (opcional), establecimiento (opcional), fuente obligatoria, validación registrada si se completa, motivo y vigencia. Ningún convenio se infiere de la categoría. | Caso de uso, Base |
| RN-LAB-02 | Un legajo tiene como máximo una asignación laboral vigente; las vigencias no se solapan y nunca se pisan. Una nueva asignación empieza después del inicio de la abierta y la cierra el día previo. | Dominio, Base |
| RN-LAB-03 | Un legajo activo sin asignación laboral vigente no se bloquea: se muestra «Sin asignación laboral validada» y sigue operable. | Caso de uso, Pantalla |
| RN-LAB-04 | El establecimiento asignado pertenece a la empresa activa y está activo; el código de establecimiento es único dentro de la empresa. No se desactiva un establecimiento con asignaciones laborales vigentes. | Caso de uso, Base |
| RN-LAB-05 | Los establecimientos y las asignaciones laborales quedan auditados; las asignaciones históricas no se reescriben ni se borran, solo se cierran al abrir una nueva. RRHH valida actividad, jurisdicción y establecimientos; el estudio contable valida convenio y acuerdos (ADR 0027). | Base |

### Reglas de categorías y precios

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-CAT-01 | El código de categoría es único dentro de la empresa. | Base |
| RN-CAT-02 | La modalidad no cambia una vez que la categoría tiene precios. | Caso de uso |
| RN-CAT-03 | El precio de una categoría cambia siempre el primer día de un mes. | Dominio |
| RN-CAT-04 | Un nuevo precio empieza después del inicio del precio vigente. El vigente termina el día anterior. | Dominio, Base |
| RN-CAT-05 | Hay un solo precio vigente por categoría y los precios nunca se solapan. | Base |
| RN-CAT-06 | El importe es mayor que cero. | Base |
| RN-CAT-07 | Un precio cerrado no se modifica ni se borra. El vigente se corrige o se borra solo si ninguna línea de planilla lo usa, en cualquier estado de la planilla (borrador, enviada o pagada): es un precio protegido. El historial indica si cada precio está protegido. Con el precio protegido, el nombre de la categoría igual se puede guardar por separado, sin tocar el precio. | Base, Caso de uso |
| RN-CAT-08 | Si el nuevo precio rige desde antes del último día del último período pagado, el sistema avisa que el cambio es retroactivo. No lo impide. A estos efectos el cierre es el estado `PAGADA`; una planilla `ENVIADA_A_FINANZAS` no cuenta como período pagado. | Caso de uso |
| RN-CAT-09 | No se desactiva una categoría con empleados asignados vigentemente. | Caso de uso |
| RN-CAT-10 | El nombre se puede corregir, incluso si el precio vigente está protegido (se guarda sin tocar el precio); el código (RN-CAT-01) y la modalidad (RN-CAT-02) no cambian. | Caso de uso |

### Reglas de horarios (M2.1)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-HOR-01 | Un empleado tiene una sola vigencia de horario abierta; las vigencias no se solapan y guardar una nueva cierra la abierta el día previo. | Dominio, Base, Caso de uso |
| RN-HOR-02 | Cada jornada se define con uno o más tramos, en minutos enteros. Los minutos programados son la suma de la duración de los tramos; el intervalo entre tramos es una pausa y no cuenta. | Dominio, Base |
| RN-HOR-03 | Un tramo que cruza la medianoche reparte sus minutos entre las dos fechas calendario: hasta las 24:00 en la fecha del tramo y el resto en la fecha siguiente. | Dominio |
| RN-HOR-04 | La semana del ciclo se cuenta en bloques de siete días desde la fecha de inicio de la vigencia; un ciclo de N semanas se repite cada N semanas, incluso al cruzar mes y año. | Dominio |
| RN-HOR-05 | Las reglas mensuales fijan la jornada del n-ésimo día de la semana del mes (1 a 5); si el mes no tiene esa ocurrencia, la regla no aplica ese mes. | Dominio, Base |
| RN-HOR-06 | Cada fecha toma su jornada de una sola regla, por precedencia: primero la excepción de esa fecha, después la regla mensual que aplique y por último la regla semanal del día según la semana del ciclo. Así las reglas combinadas no duplican tramos. | Dominio |
| RN-HOR-07 | Los minutos programados se calculan solo dentro de las fechas activas del legajo (desde el ingreso y hasta el egreso si hay); los minutos cruzados que caen en una fecha inactiva no cuentan. | Dominio |
| RN-HOR-08 | La excepción por fecha agrega, cambia o quita la jornada de un día y debe caer dentro de la vigencia; agregar sobre una fecha con excepción la reemplaza. | Dominio, Base |
| RN-HOR-09 | Un legajo sin horario configurado no tiene jornada programada: se muestra «Sin horario configurado» y se conserva la carga manual de horas. Los legajos existentes no reciben un horario supuesto. | Caso de uso, Pantalla |
| RN-HOR-10 | Los cambios de horario quedan auditados: quién creó o modificó cada vigencia, regla, tramo o excepción y cuándo. | Base (triggers) |

### Operaciones del módulo

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Crear empleado | UC-06 | `personal:escribir` | Empleado y sus dos asignaciones iniciales en una transacción. `EMP-DNI-DUPLICADO`, `EMP-LEGAJO-DUPLICADO`, `EMP-SIN-ASIGNACION-INICIAL` |
| Editar datos del empleado | UC-07 | `personal:escribir` | No edita fechas de ingreso ni de egreso. |
| Registrar baja | UC-08 | `personal:escribir` | Cierra asignaciones y calcula el saldo de vacaciones del último período. `EMP-BAJA-INVALIDA` |
| Cambiar de unidad de negocio | UC-09 | `personal:escribir` | Cierra la asignación anterior y abre una nueva. `EMP-VIGENCIA-SOLAPADA` |
| Cambiar categoría de un empleado | UC-12 | `categorias:administrar` | Ídem, sobre la asignación de categoría. `EMP-VIGENCIA-SOLAPADA` |
| Gestionar categorías | UC-10 | `categorias:administrar` | `CAT-CODIGO-DUPLICADO`, `CAT-MODALIDAD-INMUTABLE`, `CAT-CON-EMPLEADOS` |
| Editar nombre y corregir precio vigente | UC-10 | `categorias:administrar` | Corrige el nombre y el importe/la fecha desde del precio abierto en una transacción, con bloqueo de la categoría. Un precio cerrado o en uso en una línea no se corrige (RN-CAT-07): se muestra protegido, el nombre se guarda por separado y se ofrece agregar un nuevo precio (UC-11) en la misma categoría. `CAT-NOMBRE-VACIO`, `CAT-VIGENCIA-SOLAPADA`, `CAT-PRECIO-EN-USO`, `CAT-SIN-PRECIO-VIGENTE`, `CAT-NO-ENCONTRADA` |
| Cambiar precio de categoría | UC-11 | `categorias:administrar` | Cierra el precio vigente y abre el nuevo en una transacción, con bloqueo de la categoría. Si la vigencia es anterior al último período pagado, avisa el carácter retroactivo sin impedirlo (RN-CAT-08). `CAT-FECHA-NO-PRIMER-DIA`, `CAT-VIGENCIA-SOLAPADA`, `CAT-PRECIO-EN-USO` |
| Consultar legajo e historial | UC-13 | `personal:leer` | Un jefe ve solo su unidad; un empleado, solo su legajo. |
| Adjuntar documento al legajo | UC-14 | `personal:escribir` | Valida tipo y tamaño antes de subir. El documento queda pendiente de clasificación (RN-EMP-13). |
| Clasificar documento del legajo | UC-78 | `personal:escribir` (ADMIN y RRHH) | Cambia la clasificación a sensible o no sensible dentro de la empresa activa y audita el cambio efectivo (RN-EMP-13). |
| Eliminar documentación laboral | UC-79 | `personal:escribir` para legajo; `faltas:justificar` para certificados (ADMIN y RRHH) | RN-DOC-01. Un bloqueo de conservación vigente impide iniciar la eliminación y frena la confirmación de una ya preparada (RN-DOC-02). |
| Gestionar bloqueos de conservación | UC-80 | `personal:escribir` para legajo; `disciplina:leer` para certificados (ADMIN y RRHH) | Registra o levanta un bloqueo manual sin vencimiento automático, con motivo obligatorio (RN-DOC-02). |
| Tramitar solicitudes del titular | UC-81 | Titular vinculado con `personal:leer`; atención por ADMIN y RRHH | Solicitudes de acceso, rectificación o supresión sin mensajes libres (RN-DOC-03). |
| Asignar régimen laboral a un legajo | UC-82 | `personal:escribir` | Guarda régimen, convenio opcional, establecimiento opcional, fuente, validación y vigencia; cierra la anterior el día previo (RN-LAB-01/02/05). `EMP-VIGENCIA-SOLAPADA`, `EMP-NO-ENCONTRADO`, `LAB-REGIMEN-REQUERIDO`, `LAB-FUENTE-REQUERIDA`, `LAB-ESTABLECIMIENTO-NO-DISPONIBLE` |
| Gestionar establecimientos | UC-83 | `personal:escribir` (crear/desactivar); `personal:leer` (listar) | Alta con código único por empresa, nombre y jurisdicción; desactivación bloqueada con asignaciones vigentes (RN-LAB-04/05). `LAB-CODIGO-DUPLICADO`, `LAB-NOMBRE-REQUERIDO`, `LAB-CODIGO-REQUERIDO`, `LAB-ESTABLECIMIENTO-CON-ASIGNACIONES`, `LAB-NO-ENCONTRADO` |
| RN-FAL-13 | El cruce de una falta muestra días y minutos con efecto en el sueldo separados del total faltado, según la condición guardada al registrarla (RN-FAL-04, ADR 0011) mientras no esté justificada; justificar o borrar la falta actualiza el cruce. | Dominio |

### Reglas de faltas contra la jornada y horas adicionales (M2.2)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-FAL-11 | Cada falta se cruza con la jornada programada de cada fecha; una fecha sin jornada no produce horas faltadas ni días de trabajo afectados. | Dominio |
| RN-FAL-12 | Los días y minutos de falta se calculan con la vigencia del horario y solo dentro de las fechas activas del legajo; los minutos se atribuyen a cada fecha calendario, con el reparto de medianoche al cruzar el límite mensual (RN-HOR-03). | Dominio |
| RN-FAL-13 | Los días y minutos con efecto en el sueldo se muestran separados del total faltado y siguen la condición guardada en la falta (RN-FAL-04, ADR 0011) mientras no esté justificada; justificar o borrar la falta actualiza el cruce. | Dominio |
| RN-HOR-11 | Cada carga de horas adicionales identifica empleado, fecha y un solo modo: minutos (1 a 1440) o tramo válido, que puede cruzar medianoche. La carga idéntica (reintento o doble envío) se rechaza y los tramos de una fecha no se solapan. | Dominio, Base |
| RN-HOR-12 | Las horas adicionales se cargan con motivo obligatorio y quedan auditadas. M2.3 las clasifica por recargo vigente y estima su importe solo para una categoría horaria con precio (RN-LIQ-26 y RN-LIQ-27); todavía no entran como importe en la planilla hasta M4.1/M4.2. | Base, Caso de uso |

| Cargar horas adicionales | UC-42 | `horas:cargar` | Una carga por empleado y fecha en un solo modo (minutos o tramo, que puede cruzar medianoche), con motivo y auditoría. La propuesta las clasifica por recargo, pero no entran como importe en la planilla hasta M4 (RN-HOR-11 y RN-HOR-12). La carga idéntica por reintento y el solape de tramos de una fecha se rechazan. Un jefe carga solo su unidad. `HOR-MINUTOS-INVALIDOS`, `HOR-TRAMO-INVALIDO`, `HOR-MODO-INVALIDO`, `HOR-MOTIVO-REQUERIDO`, `HOR-HORA-DUPLICADA`, `HOR-HORA-SOLAPADA`, `HOR-FECHA-INVALIDA` |
| Cruzar una falta con la jornada | UC-19 | `faltas:revisar` | Muestra días de trabajo afectados, minutos de falta y, separado, el efecto en el sueldo según la condición guardada en la falta (RN-FAL-11 a RN-FAL-13). Justificar o borrar la falta actualiza el cruce al recalcular. `AUT-SIN-PERMISO` |

### Puertos

```ts
interface EmpleadoRepository {
  guardar(empleado: Empleado): Promise<void>;          // inserta o actualiza el agregado completo
  porId(id: EmpleadoId): Promise<Empleado | null>;
  porDni(dni: Dni): Promise<Empleado | null>;
  bloquear(id: EmpleadoId): Promise<Empleado | null>;  // SELECT ... FOR UPDATE
}

interface CategoriaRepository {
  guardar(categoria: Categoria): Promise<void>;
  porId(id: CategoriaId): Promise<Categoria | null>;
  bloquear(id: CategoriaId): Promise<Categoria | null>;
  precioEnUso(precioId: PrecioCategoriaId): Promise<boolean>;
  tieneAsignacionesVigentes(categoriaId: CategoriaId): Promise<boolean>;
}

interface RegistroHorarios {
  guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosHorarioNuevo): Promise<void>;
  agregarExcepcion(actor: ContextoUsuario, empleadoId: EmpleadoId, excepcion: ExcepcionHorario): Promise<void>;
  quitarExcepcion(actor: ContextoUsuario, empleadoId: EmpleadoId, fecha: string): Promise<void>;
}

interface LectorHorarios {
  consultar(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<HorarioLegajoVista | null>;
  datosParaCalcular(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<DatosHorarioLegajo | null>;
}

interface RegistroHorasAdicionales {
  guardar(actor: ContextoUsuario, datos: HorasAdicionalesNuevas): Promise<void>;
}

interface LectorHorasAdicionales {
  consultar(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<HorasAdicionalesVista | null>;
}

// Cruce puro falta ↔ jornada (RN-FAL-11 a RN-FAL-13), sobre jornadas ya calculadas:
cruzarFaltaConJornada(falta: DatosFaltaParaCruce, jornadas: readonly JornadaFecha[]): CruceFaltaJornada

// Cálculo puro, sin base: jornadas por fecha en minutos enteros (RN-HOR-03 a RN-HOR-09).
calcularJornadasProgramadas(datos: DatosJornadas): JornadaFecha[]
```

### Reglas de entregas, equipos, depósitos y renovaciones (TK-19)

Contexto independiente de los datos personales, vinculado al empleado por su identificador. El dominio es puro; la persistencia usa funciones `private` transaccionales con RLS como segunda barrera.

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-EQU-01 | Las existencias se controlan por depósito + artículo + variante: los saldos de variantes o depósitos distintos nunca se mezclan. Ropa en unidades, calzado en pares. | Base, Caso de uso |
| RN-EQU-02 | Una entrega con varias líneas se confirma en una sola transacción: si una línea falla (stock insuficiente, cantidad no positiva, equipo no disponible) no persiste ninguna, y reintentar la misma confirmación con la misma clave no duplica la entrega. | Dominio, Base, Caso de uso |
| RN-EQU-03 | Artículos y depósitos no se borran si tienen historia: se inactivan. Cada línea de entrega guarda el nombre, la unidad, el seguimiento, la devolución y el plazo aplicados, de modo que cambiar el catálogo no reescribe entregas anteriores. | Base, Caso de uso |
| RN-EQU-04 | Un equipo con seguimiento unitario tiene código interno único y nunca queda bajo la responsabilidad de dos empleados a la vez; solo se entrega si está disponible. La reasignación procede tras resolver la asignación anterior. Si falta una serie, se lo identifica por el código interno, sin inventar datos. | Base, Caso de uso |
| RN-EQU-05 | La devolución registra estado y cantidad, admite devoluciones parciales en artículos por cantidad y nunca excede el pendiente. Solo lo apto se reincorpora a disponible, en el depósito de recepción. | Dominio, Base |
| RN-EQU-06 | La pérdida o el robo cierran el pendiente sin reincorporar stock ni habilitar la reasignación del equipo; no cuentan como devolución apta. | Base |
| RN-EQU-07 | La baja muestra los pendientes de devolución pero no los bloquea ni crea devoluciones ficticias; se pueden recibir después del egreso. No se registran entregas con fecha posterior al egreso (o anterior al ingreso). | Caso de uso, Pantalla |
| RN-EQU-08 | El plazo de renovación se configura por artículo en meses calendario; la próxima renovación se calcula desde la entrega inicial o la renovación efectivamente entregada, con el último día válido del mes destino cuando no existe el día original. | Dominio |
| RN-EQU-09 | El reemplazo anticipado exige motivo y mantiene la fecha de renovación original por defecto; RRHH puede reiniciar el plazo desde la fecha efectiva y ve la fecha resultante antes de guardar. La decisión y ambas fechas quedan en la historia. | Dominio, Base, Caso de uso |
| RN-EQU-10 | Los listados de próximas/vencidas excluyen artículos sin plazo y legajos con baja efectiva, sin borrar su historia. Una renovación pendiente nunca reserva ni descuenta stock. | Caso de uso, Base |
| RN-EQU-11 | Todo movimiento de stock guarda fecha efectiva, usuario, cantidad y motivo cuando corresponda; el saldo no se edita directamente y las correcciones usan movimientos compensatorios. Los cambios quedan auditados. | Base |
| RN-EQU-12 | El traslado entre depósitos se confirma en una sola operación (salida del origen y entrada del destino vinculadas, en una transacción); el destino recibe saldo al confirmarse. | Base, Caso de uso |

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Administrar catálogo, depósitos y equipos | UC-47 | `equipos:administrar` | Códigos internos únicos; inactivar, no borrar, lo que tiene historia. `EQU-CODIGO-DUPLICADO`, `EQU-ARTICULO-INEXISTENTE`, `EQU-DEPOSITO-INEXISTENTE` |
| Registrar movimientos de stock | UC-48 | `equipos:operar` | Ingresos, ajustes con motivo y traslados vinculados; saldos bloqueados contra concurrencia. `EQU-STOCK-INSUFICIENTE`, `EQU-CANTIDAD-INVALIDA`, `EQU-MOTIVO-REQUERIDO` |
| Registrar entrega en el legajo | UC-49 | `equipos:operar` | Varias líneas en una transacción, idempotente por clave; bloquea stock insuficiente y fechas fuera de la relación laboral. `EQU-ENTREGA-POST-EGRESO`, `EQU-EQUIPO-NO-DISPONIBLE`, `EQU-REEMPLAZO-SIN-MOTIVO` |
| Registrar devolución | UC-50 | `equipos:operar` | Parcial o total; solo lo apto reingresa. `EQU-DEVOLUCION-EXCEDIDA`, `EQU-DEPOSITO-REQUERIDO` |
| Consultar entregas, equipos, depósitos y existencias | UC-51 | `equipos:leer` | Un jefe solo sus unidades; un empleado, solo su legajo. Finanzas no accede por `personal:leer`. |
| Consultar renovaciones | UC-52 | `equipos:leer` | Próximas y vencidas, sin plazo excluido y sin bajas efectivas (RN-EQU-10). |

### Puertos del contexto

```ts
interface RegistroEntregas {
  administrar(actor, comando): Promise<void>;      // UC-47
  moverStock(actor, comando): Promise<void>;       // UC-48
  registrarEntrega(actor, comando): Promise<number>; // UC-49, idempotente
  registrarDevolucion(actor, comando): Promise<void>; // UC-50
}
interface LectorEntregas {
  depositos(actor, filtros): Promise<ExistenciaVista[]>;      // UC-51
  legajo(actor, empleadoId): Promise<EntregasLegajoVista | null>; // UC-51
  opcionesEntrega(actor, empleadoId): Promise<OpcionesEntrega | null>; // UC-49
  renovaciones(actor): Promise<RenovacionVista[]>;            // UC-52
  pendientes(actor, empleadoId): Promise<PendienteVista[]>;   // UC-08 (aviso en la baja)
}
```

## 6. Disciplina

### Modelo

```mermaid
classDiagram
    class Falta {
        +FaltaId id
        +EmpleadoId empleado
        +TipoFaltaId tipo
        +boolean descuentaSueldo
        +boolean exigeCertificado
        +Fecha fechaDesde
        +Fecha fechaHasta
        +EstadoJustificacion estado
        +string justificacion
        +Lista certificados
        +dias() number
        +descuenta() boolean
        +presentarJustificacion(texto, certificados) void
        +aprobarJustificacion(revisor) void
        +rechazarJustificacion(revisor, motivo) void
    }
    class TipoFalta {
        +TipoFaltaId id
        +string codigo
        +boolean descuentaSueldo
        +boolean exigeCertificado
    }
    class Sancion {
        +SancionId id
        +EmpleadoId empleado
        +NivelSancionId nivel
        +Fecha fechaHecho
        +Fecha fechaAplicacion
        +Fecha vencimiento
        +EstadoSancion estado
        +FaltaId faltaOrigen
        +estaVigenteEn(fecha) boolean
        +anular(revisor, motivo) void
    }
    class NivelSancion {
        +NivelSancionId id
        +string codigo
        +number pesoRiesgo
        +number vigenciaMeses
    }
    Falta "1" *-- "*" Certificado
    Falta --> TipoFalta
    Falta "1" <-- "0..1" Sancion : origen
    Sancion --> NivelSancion
    Empleado "1" <-- "*" Falta
    Empleado "1" <-- "*" Sancion
```

### Estados de la falta

```mermaid
stateDiagram-v2
    state "Sin justificar" as SIN_JUSTIFICAR
    state "Pendiente de revisión" as PENDIENTE_REVISION
    state "Justificada" as JUSTIFICADA
    state "Rechazada" as RECHAZADA
    [*] --> SIN_JUSTIFICAR : registran la falta
    [*] --> PENDIENTE_REVISION : registran la falta con justificación y certificado
    SIN_JUSTIFICAR --> PENDIENTE_REVISION : presentan la justificación
    RECHAZADA --> PENDIENTE_REVISION : presentan una nueva justificación
    PENDIENTE_REVISION --> JUSTIFICADA : aprueban
    PENDIENTE_REVISION --> RECHAZADA : rechazan con motivo
    JUSTIFICADA --> [*]
```

### Estados de la sanción

```mermaid
stateDiagram-v2
    state "Vigente" as VIGENTE
    state "Vencida, se calcula por fecha" as VENCIDA
    state "Anulada" as ANULADA
    [*] --> VIGENTE : registran la sanción
    VIGENTE --> VENCIDA : pasa la fecha de vencimiento
    VIGENTE --> ANULADA : RRHH anula con motivo
    VENCIDA --> [*]
    ANULADA --> [*]
```

La sanción guarda solo `VIGENTE` o `ANULADA`. "Vencida" se deriva comparando la fecha de vencimiento con hoy, así el cambio no depende de un proceso que corra a medianoche.

### Reglas de faltas

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-FAL-01 | La fecha hasta es mayor o igual que la desde, y la desde no es posterior a hoy. | Dominio |
| RN-FAL-02 | Solo se registran faltas de empleados activos en la fecha de inicio. | Caso de uso |
| RN-FAL-03 | Las faltas de un empleado no se superponen. | Base |
| RN-FAL-04 | Una falta descuenta si la condición guardada en ella al registrarse indica que descuenta y no está justificada. Las pendientes de revisión cuentan como que descuentan hasta resolverse. Cambiar el tipo no altera faltas ya registradas (ADR 0011). | Dominio, Base |
| RN-FAL-05 | Presentar una justificación exige el texto y, si la condición guardada en la falta al registrarse lo exige, al menos un certificado. | Dominio, Base |
| RN-FAL-06 | Solo RRHH o el jefe de la unidad del empleado resuelven una justificación. La lectura del detalle de revisión alcanza también a ADMIN, que tiene `faltas:revisar` y alcance de toda la empresa (matriz de `docs/04-uml.md`; TK-45). | Caso de uso, Base |
| RN-FAL-07 | Rechazar exige motivo. Una falta rechazada acepta una nueva justificación. Una justificada no cambia. | Dominio |
| RN-FAL-08 | Un empleado solo justifica sus propias faltas. ADMIN o RRHH, con `faltas:justificar` activo en la empresa activa, puede presentar la justificación de cualquier falta de esa empresa (UC-18, ADR 0018). Quien presenta no cambia tipo ni fechas. | Caso de uso, Base |
| RN-FAL-09 | Las faltas con fecha en un período con planilla pagada no se modifican ni se borran. | Caso de uso |
| RN-FAL-10 | Una falta se puede borrar mientras su período no tenga planilla pagada. Si hay un borrador, hay que regenerarlo. | Caso de uso |
| RN-FAL-14 | Los certificados de una falta (documentos sensibles, ADR 0024) solo se pueden listar, ver y descargar con perfil `ADMIN` o `RRHH`, membresía y permiso de lectura correspondiente activos (`disciplina:leer`) sobre la empresa activa a la que pertenece la falta. Se conservan los permisos de carga de UC-18; adjuntar no habilita a listar, ver ni descargar, ni siquiera al titular sobre su propio adjunto. | Caso de uso, Base |

### Borrado de documentación laboral

**RN-DOC-01 (TK-72, ADR 0024).** Solo ADMIN o RRHH, con el permiso correspondiente en la empresa activa, puede iniciar manualmente el borrado de un documento del legajo o un certificado de falta. La solicitud requiere motivo. El adjunto deja de poder descargarse mientras se elimina su objeto privado; si la operación falla, se puede reintentar. Se auditan la solicitud y la confirmación, sin nombre, ruta ni contenido del archivo. El borrado de un certificado no altera la falta ni el resultado de la justificación. Para borrar una falta con certificados, primero hay que eliminar esos adjuntos por UC-79. No se admite eliminar una constancia vinculada a una entrega. Los archivos no vencen automáticamente. Un bloqueo vigente de UC-80 frena este circuito según RN-DOC-02.

**RN-DOC-02 (TK-88, ADR 0026).** ADMIN o RRHH de la empresa exacta del documento puede registrar o levantar un bloqueo de conservación, con el permiso del módulo según el tipo (`personal:escribir` para documentos del legajo; `disciplina:leer` para certificados) y un motivo de 1 a 500 caracteres tras recortar espacios. No hay vencimiento automático ni plazo legal codificado en la aplicación: el bloqueo nace y muere por decisión manual. Solo puede haber un bloqueo activo por documento; el registro guarda actor, fecha y motivo, y el levantamiento guarda los suyos. El listado de bloqueos y sus motivos solo se expone a ADMIN o RRHH de esa empresa; los listados habituales de documentos solo muestran que el archivo está bloqueado, sin el motivo. Si el bloqueo está vigente al preparar un borrado, UC-79 no lo inicia (`DOC-CONSERVACION`). Si se registra cuando el borrado ya está preparado, la confirmación no elimina los metadatos y la operación queda pendiente hasta levantar el bloqueo y reintentarla. Las copias de seguridad y su restauración siguen fuera de la aplicación, a cargo de la administración del servidor (ADR 0024).

**RN-DOC-03 (TK-88, ADR 0026).** El usuario vinculado al legajo de la empresa exacta puede crear una solicitud de acceso, rectificación o supresión, general o sobre un documento propio concreto del legajo o un certificado de sus faltas, sin mensajes libres. El titular solo ve sus solicitudes. ADMIN o RRHH de la misma empresa las lista y las marca atendidas, con actor y fecha. Marcar atendida registra la gestión, pero no concede por sí sola acceso a un documento sensible, no rectifica datos ni borra archivos: cada resultado sigue las autorizaciones y operaciones propias (UC-78, UC-79 y RN-FAL-14). Una solicitud ajena o de otra empresa no se revela.

### Reglas de sanciones

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-SAN-01 | La fecha del hecho no es posterior a la de aplicación, y la de aplicación no es futura. | Dominio |
| RN-SAN-02 | Solo se sanciona a empleados activos en la fecha del hecho. | Caso de uso |
| RN-SAN-03 | El vencimiento se calcula al crear: fecha de aplicación más la vigencia en meses del nivel. No cambia si después se edita el nivel. | Dominio |
| RN-SAN-04 | Solo las sanciones vigentes cuentan para el riesgo disciplinario. | Dominio |
| RN-SAN-05 | Anular exige motivo, lo hace solo RRHH y es irreversible. | Dominio, Caso de uso |
| RN-SAN-06 | El jefe de unidad solo sanciona a empleados de sus unidades. | Caso de uso, Base |
| RN-SAN-07 | Una sanción puede referenciar una falta, que debe ser del mismo empleado. | Caso de uso |
| RN-SAN-08 | Un nivel en uso no se borra. Se desactiva para usos futuros. | Caso de uso |

### Operaciones del módulo

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Gestionar tipos de falta y niveles | UC-16 | `disciplina:administrar` | `SAN-NIVEL-EN-USO`. Los cambios de indicadores del tipo aplican a faltas nuevas; las ya registradas conservan las suyas (ADR 0011). |
| Registrar falta | UC-17 | `faltas:registrar` | Un jefe registra solo en su unidad. `FAL-FECHAS-INVALIDAS`, `FAL-EMPLEADO-INACTIVO`, `FAL-SOLAPADA` |
| Presentar justificación | UC-18 | `faltas:justificar` | Un empleado, solo sus faltas; ADMIN o RRHH, cualquier falta de la empresa activa (ADR 0018). `FAL-JUSTIFICACION-INCOMPLETA`, `FAL-TRANSICION-INVALIDA` |
| Revisar justificación | UC-19 | `faltas:revisar` | `FAL-TRANSICION-INVALIDA`, `FAL-MOTIVO-REQUERIDO` |
| Listar, ver y descargar certificados | UC-18, UC-19 (detalle) | `disciplina:leer` + perfil `ADMIN`/`RRHH` en la empresa activa | Entrega parcial (TK-72; RN-FAL-14, ADR 0024): solo Admin y RRHH de la empresa de la falta, con el permiso activo, reciben el listado y la URL firmada de vista previa o descarga. Sin acceso no se devuelve listado ni enlace, aunque se haya adjuntado el certificado por UC-18. |
| Registrar sanción | UC-20 | `sanciones:registrar` | Calcula el vencimiento. `SAN-FECHAS-INVALIDAS`, `SAN-EMPLEADO-INACTIVO` |
| Anular sanción | UC-21 | `sanciones:anular` | `SAN-TRANSICION-INVALIDA`, `SAN-MOTIVO-REQUERIDO` |

### Puertos

```ts
interface FaltaRepository {
  guardar(falta: Falta): Promise<void>;
  porId(id: FaltaId): Promise<Falta | null>;
  bloquear(id: FaltaId): Promise<Falta | null>;
  delEmpleadoEntre(empleadoId: EmpleadoId, desde: Fecha, hasta: Fecha): Promise<Falta[]>;
}

interface SancionRepository {
  guardar(sancion: Sancion): Promise<void>;
  porId(id: SancionId): Promise<Sancion | null>;
  vigentesDe(empleadoId: EmpleadoId, fecha: Fecha): Promise<Sancion[]>;
}
```

## 7. Vacaciones

### Modelo

```mermaid
classDiagram
    class EscalaAntiguedad {
        +EscalaId id
        +EmpresaId empresa
        +number aniosDesde
        +number aniosHasta
        +number dias
        +diasPara(anios) number
    }
    class SaldoVacaciones {
        +SaldoId id
        +EmpleadoId empleado
        +number anioPeriodo
        +number diasCorresponden
        +number aniosAntiguedad
        +number diasTrabajados
        +disponibles(aprobadas) number
    }
    class SolicitudVacaciones {
        +SolicitudId id
        +EmpleadoId empleado
        +number anioPeriodo
        +Fecha fechaDesde
        +Fecha fechaHasta
        +number dias
        +EstadoSolicitud estado
        +UsuarioId solicitadaPor
        +aprobar(revisor) void
        +rechazar(revisor, motivo) void
        +cancelar(usuario, motivo) void
        +estaGozadaEn(fecha) boolean
        +solapaCon(otra) boolean
    }
    class GrupoCobertura {
        +GrupoCoberturaId id
        +EmpresaId empresa
        +string nombre
        +number coberturaMinima
        +Lista integrantes
        +boolean activo
    }
    Empleado "1" <-- "*" SaldoVacaciones
    Empleado "1" <-- "*" SolicitudVacaciones
    SaldoVacaciones "1" <-- "*" SolicitudVacaciones : descuenta
    GrupoCobertura "*" --> "*" Empleado : integra
```

`CalculadoraDeDias` es un servicio de dominio puro: recibe la antigüedad, los días trabajados en el período y la escala, y devuelve los días que corresponden.

### Estados de la solicitud

```mermaid
stateDiagram-v2
    state "Solicitada" as SOLICITADA
    state "Aprobada" as APROBADA
    state "Rechazada" as RECHAZADA
    state "Cancelada" as CANCELADA
    [*] --> SOLICITADA : el empleado solicita
    SOLICITADA --> APROBADA : jefe o RRHH aprueba
    SOLICITADA --> RECHAZADA : rechazan con motivo
    SOLICITADA --> CANCELADA : el empleado cancela
    APROBADA --> CANCELADA : se cancela antes de la fecha de inicio
    RECHAZADA --> [*]
    CANCELADA --> [*]
```

Una solicitud aprobada es **gozada** cuando la fecha de fin pasó. También se calcula por fecha y no se guarda.

### Reglas

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-VAC-01 | La escala de antigüedad no tiene huecos ni solapamientos dentro de una empresa. | Base |
| RN-VAC-02 | La antigüedad de un período vacacional son los años cumplidos al 31 de diciembre de ese período. | Dominio |
| RN-VAC-03 | Quien trabajó el año completo tiene los días de la escala para su antigüedad. | Dominio |
| RN-VAC-04 | Quien trabajó parte del año tiene un día por cada veinte días trabajados, redondeado hacia abajo. | Dominio |
| RN-VAC-05 | Los días de un período vacacional se pueden pedir desde el 1.º de enero del año siguiente y su goce debe estar contenido entre el 1 de octubre de ese año y el 30 de abril del siguiente (LCT art. 154). Fuera de esa ventana solo se admite con una excepción documentada en la solicitud (mutuo acuerdo o convenio). | Dominio, Base |
| RN-VAC-06 | Una solicitud descuenta días de un solo saldo y, si el goce se fracciona, cada tramo tiene al menos 7 días corridos (LCT art. 154). Un tramo menor solo se admite con la excepción documentada de RN-VAC-05. | Dominio, Base |
| RN-VAC-07 | Los días pedidos son los días corridos entre las dos fechas, incluidas. | Dominio, Base |
| RN-VAC-08 | No se aprueba una solicitud cuyos días superan el saldo disponible, contando las solicitudes ya aprobadas. | Dominio |
| RN-VAC-09 | Dos solicitudes aprobadas del mismo empleado no se superponen. | Caso de uso |
| RN-VAC-10 | Rechazar exige motivo. | Dominio |
| RN-VAC-11 | Un empleado cancela su propia solicitud aprobada solo antes de la fecha de inicio. RRHH, en cualquier momento. Cancelar devuelve los días al saldo. | Dominio, Caso de uso |
| RN-VAC-12 | Los saldos se calculan al cerrar el año y al registrar una baja. Un saldo con solicitudes aprobadas no se recalcula. | Caso de uso |
| RN-VAC-13 | Un grupo de cobertura se arma manualmente con Admin o RRHH (`vacaciones:administrar`); nunca se infiere de la categoría. La configuración guarda el grupo, sus integrantes y su cobertura mínima, con auditoría. | Caso de uso, Base |
| RN-VAC-14 | La cobertura se mide por cada jornada programada del grupo. Cuentan las vacaciones aprobadas; las solicitudes pendientes solo generan advertencia. Otras ausencias no cuentan. | Dominio, Caso de uso |
| RN-VAC-15 | Ninguna advertencia de cobertura bloquea: se muestra al elegir fechas y se vuelve a calcular al aprobar, en la misma transacción que saldo y aprobación y serializando las decisiones sobre el grupo. El mensaje da fechas y grupo, sin datos de empleados fuera del alcance. | Caso de uso, Base |
| RN-VAC-16 | Cancelar una solicitud devuelve la disponibilidad al grupo desde esa cancelación. Un cambio de composición o de cobertura mínima no modifica vacaciones ya aprobadas, pero al activarlo se informan los conflictos preexistentes. | Caso de uso |
| RN-VAC-17 | Al aprobar se registra la notificación escrita del inicio (fecha y medio; LCT art. 154). Si el aviso es menor a 30 días antes del inicio se advierte sin bloquear, con el mismo criterio que RN-VAC-15. | Caso de uso, Base |
| RN-VAC-18 | La novedad de inicio de goce lista las vacaciones aprobadas que comienzan en un período, para pagar la retribución al inicio (LCT art. 155) sin liquidar oficialmente; no reescribe saldos ni solicitudes (ADR 0028). | Caso de uso, Base |

Las reglas RN-VAC-04 y RN-VAC-05 siguen el régimen general argentino. **A validar con el convenio que aplique a la empresa** antes de la fase 4.

### Operaciones del módulo

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Gestionar escala de antigüedad | UC-22 | `vacaciones:administrar` | `VAC-ESCALA-SOLAPADA`, `VAC-ESCALA-INVALIDA` (huecos, falta de cobertura o valores inválidos) |
| Calcular saldos del período | UC-23 | `vacaciones:administrar` | Un saldo por empleado y período. |
| Solicitar vacaciones | UC-24 | `vacaciones:solicitar` | Un empleado, solo para sí (también sin legajo vinculado: no puede pedir para otro). Admin y RRHH pueden cargar para otro empleado (M1.4) y la solicitud audita actor (`solicitada_por`) y destinatario (`empleado_id`). La ventana de goce y el tramo mínimo se validan con la excepción documentada opcional (RN-VAC-05/06). La carga queda siempre pendiente (`SOLICITADA`) y sigue el flujo de revisión de UC-25, que al aprobar revalida saldo y solapamiento. `VAC-SALDO-INSUFICIENTE`, `VAC-PERIODO-NO-DISPONIBLE`, `VAC-FUERA-DE-VENTANA`, `VAC-TRAMO-MENOR-A-SIETE`, `VAC-SALDO-NO-CALCULADO`, `VAC-FECHAS-INVALIDAS` |
| Aprobar o rechazar solicitud | UC-25 | `vacaciones:aprobar` | Bloquea el saldo antes de verificar. Al aprobar registra el aviso (fecha y medio) y advierte si es menor a 30 días sin bloquear (RN-VAC-17). `VAC-SALDO-INSUFICIENTE`, `VAC-SOLAPADA`, `VAC-MOTIVO-REQUERIDO`, `VAC-AVISO-MEDIO-REQUERIDO`, `VAC-SOLICITUD-NO-ENCONTRADA`, `VAC-SALDO-NO-CALCULADO`, `VAC-TRANSICION-INVALIDA` |
| Consultar novedad de inicio de goce | UC-84 | `vacaciones:administrar` | Vacaciones aprobadas que comienzan en el período pedido, para pagar al inicio (RN-VAC-18). |
| Cancelar solicitud | UC-26 | `vacaciones:solicitar` | `VAC-TRANSICION-INVALIDA`, `VAC-SOLICITUD-NO-ENCONTRADA` |
| Ver calendario | UC-27 | `vacaciones:leer` | Un jefe ve solo su unidad. |
| Gestionar grupos y cobertura | UC-44 | `vacaciones:administrar` | La advertencia de cobertura se calcula en UC-24 y UC-25 sin bloquear (RN-VAC-13 a RN-VAC-16). |

### Puertos

```ts
interface VacacionesRepository {
  guardarSaldo(saldo: SaldoVacaciones): Promise<void>;
  guardarSolicitud(solicitud: SolicitudVacaciones): Promise<void>;
  saldoDe(empleadoId: EmpleadoId, anioPeriodo: number): Promise<SaldoVacaciones | null>;
  solicitudPorId(id: SolicitudId): Promise<SolicitudVacaciones | null>;
  bloquearSaldo(empleadoId: EmpleadoId, anioPeriodo: number): Promise<SaldoVacaciones | null>;
  aprobadasDe(empleadoId: EmpleadoId): Promise<SolicitudVacaciones[]>;
}
```

### Reglas de licencias (TK-73, ADR 0029)

| Regla | Texto | Dónde rige |
|---|---|---|
| RN-LIC-01 | Cada empresa tiene un catálogo editable de tipos de licencia (`codigo` único por empresa, nombre, unidad corridos/hábiles, días de referencia o variable, remunerada, exige certificado y categoría). Al crear la empresa se siembra el mínimo de la LCT (arts. 158, 177 y 208–210); el convenio aplicable puede mejorarlo (TK-70). Un tipo con solicitudes vivas no se desactiva. | Dominio, Base |
| RN-LIC-02 | La solicitud propia (`licencias:solicitar`) y la carga autorizada (`licencias:cargar`) validan el rango y el solapamiento contra licencias vivas del empleado y contra sus vacaciones aprobadas. Un empleado o jefe solo pide para sí; RRHH/ADMIN cargan para cualquiera. La carga retroactiva es válida (enfermedad). | Dominio, Base |
| RN-LIC-03 | La revisión aprueba o rechaza con motivo (`licencias:aprobar`, con el alcance por unidad del jefe). El tipo que exige certificado no se aprueba sin constancia de presentación y lo resuelve RRHH/ADMIN, nunca el jefe: la revisión del documento es humana. Al aprobar se revalida el solapamiento. | Caso de uso, Base |
| RN-LIC-04 | El motivo es texto libre breve del solicitante y nunca el diagnóstico. El jefe de unidad solo ve datos operativos (empleado, tipo, fechas, estado y si hay certificado presentado), sin motivo. El adjunto documental sigue el régimen de documentos del legajo con clasificación sensible (TK-88). | Caso de uso, Base |
| RN-LIC-05 | El empleado cancela su solicitud aprobada solo antes del inicio y la solicitada en cualquier momento; RRHH/ADMIN con `licencias:cargar` cancelan cargas autorizadas con la misma regla de inicio. Toda transición queda auditada. | Dominio, Base |
| RN-LIC-06 | La novedad de inicio lista las licencias aprobadas que comienzan en un período, con su remuneración de referencia, para que el estudio las considere sin liquidar oficialmente. Una licencia aprobada no genera falta, descuento ni novedad de planilla duplicada, y no reclasifica registros anteriores (ADR 0029). | Caso de uso, Base |

Operaciones del módulo: gestionar tipos (UC-85, `licencias:administrar`), solicitar o cargar (UC-86, `licencias:solicitar`/`licencias:cargar`), aprobar o rechazar (UC-87, `licencias:aprobar`), consultar novedades de inicio (UC-88, `licencias:administrar`) y cancelar (UC-89, `licencias:solicitar`).

## 8. Liquidación

### Modelo

```mermaid
classDiagram
    class Planilla {
        +PlanillaId id
        +PeriodoId periodo
        +EstadoPlanilla estado
        +Lista lineas
        +regenerar(lineasCalculadas) void
        +agregarAjuste(linea, ajuste) void
        +enviarAFinanzas(usuario) void
        +devolver(usuario, motivo) void
        +confirmarPago(fecha) void
        +totales() TotalesPlanilla
    }
    class LineaPlanilla {
        +LineaPlanillaId id
        +EmpleadoId empleado
        +DatosCongelados datos
        +EstadoLinea estado
        +Lista detalles
        +Lista alertas
    }
    class DatosCongelados {
        +string legajo
        +string nombre
        +UnidadNegocioId unidad
        +CategoriaId categoria
        +PrecioCategoriaId precio
        +Dinero importeUnitario
        +FormaPagoId formaPago
        +Dinero remuneracionBruta
        +Dinero descuentoFaltas
        +Dinero baseCalculo
        +Dinero netoPagar
        +Dinero costoLaboral
    }
    class Detalle {
        +TipoDetalle tipo
        +ConceptoId concepto
        +string descripcion
        +EtapaAplicacion etapa
        +BaseCalculo base
        +int ordenAplicacion
        +Dinero baseMonto
        +Tasa tasa
        +Dinero importe
    }
    class Concepto {
        +ConceptoId id
        +string codigo
        +TipoConcepto tipo
        +Lista alcances
        +Lista valores
    }
    class ValorDeConcepto {
        +ValorId id
        +EtapaAplicacion etapa
        +BaseCalculo base
        +FormaValor forma
        +Dinero importeFijo
        +Tasa tasa
        +int ordenAplicacion
        +Vigencia vigencia
    }
    class FormaPago {
        +FormaPagoId id
        +string codigo
        +number porcentajeRD
        +number porcentajeMT
    }
    class PeriodoLiquidacion {
        +PeriodoId id
        +number anio
        +number mes
        +Fecha desde
        +Fecha hasta
    }
    class CargaHoraria {
        +EmpleadoId empleado
        +PeriodoId periodo
        +number horas
        +OrigenHoras origen
        +string motivo
        +UsuarioId corregidoPor
        +FechaHora corregidoEn
    }
    Planilla "1" *-- "*" LineaPlanilla
    LineaPlanilla "1" *-- "*" Detalle
    LineaPlanilla ..> DatosCongelados
    Concepto "1" *-- "1..*" ValorDeConcepto
    Planilla --> PeriodoLiquidacion
    CargaHoraria --> PeriodoLiquidacion
```

El cálculo de una línea es una función pura, `CalculadorLiquidacion.calcular(datos)`, que devuelve la línea con sus detalles y sus alertas. No toca la base: se prueba con casos de ejemplo.

### Estados de la planilla

```mermaid
stateDiagram-v2
    state "Borrador" as BORRADOR
    state "Enviada a Finanzas" as ENVIADA_A_FINANZAS
    state "Pagada" as PAGADA
    [*] --> BORRADOR : RRHH genera la planilla
    BORRADOR --> BORRADOR : recalcula o carga ajustes
    BORRADOR --> ENVIADA_A_FINANZAS : RRHH envía, sin líneas bloqueadas
    ENVIADA_A_FINANZAS --> BORRADOR : devuelven con motivo
    ENVIADA_A_FINANZAS --> PAGADA : Finanzas confirma el pago
    PAGADA --> [*]
```

### Reglas de forma de pago y conceptos

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-01 | Hay una sola planilla por período de liquidación. | Base |
| RN-LIQ-02 | Los porcentajes de una forma de pago están entre 0 y 100 y suman 100. | Dominio, Base |
| RN-LIQ-03 | Una carga de horas es única por empleado y período, no es negativa y admite hasta dos decimales. | Dominio, Base |
| RN-LIQ-04 | La tasa de un concepto va de 0 a 100. Hay una sola vigente por concepto y no se solapan. Un valor cerrado no se modifica. | Base |
| RN-LIQ-05 | Cambiar una tasa con vigencia anterior al último día del último período pagado avisa que es retroactiva. No lo impide. | Caso de uso |

### Reglas del cálculo de una línea

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-06 | Entran en la planilla todos los empleados con al menos un día activo en el período, incluidos los dados de baja dentro del período. | Dominio |
| RN-LIQ-07 | Se toma la categoría y el precio vigentes el primer día trabajado del empleado en el período. | Dominio |
| RN-LIQ-08 | La forma de pago de la línea es la del empleado por defecto. RRHH puede cambiarla en la línea antes de enviar. | Dominio |
| RN-LIQ-09 | Modalidad mensual: remuneración bruta = importe mensual × días con actividad ÷ base de días del mes. | Dominio |
| RN-LIQ-10 | Modalidad horaria: remuneración bruta = importe por hora × horas trabajadas del período. | Dominio |
| RN-LIQ-11 | Descuento por faltas, solo en la modalidad mensual: importe mensual × días de faltas que descuentan ÷ base de días del mes, sin superar los días con actividad. | Dominio |
| RN-LIQ-12 | Base de cálculo = remuneración bruta − descuento por faltas. | Dominio |
| RN-LIQ-13 | Parte en relación de dependencia = base × porcentaje RD, redondeada. Parte monotributista = base − parte en relación de dependencia. Así las dos partes siempre suman la base. | Dominio |
| RN-LIQ-14 | Aportes y contribuciones se calculan solo sobre la parte en relación de dependencia, con la tasa vigente en el primer día trabajado del período. Nada se calcula sobre la parte monotributista. | Dominio |
| RN-LIQ-15 | Los ajustes son importes fijos que afectan solo la parte en relación de dependencia y no entran en la base de aportes. | Dominio |
| RN-LIQ-16 | Neto en relación de dependencia = parte RD − aportes + ajustes netos. Neto a pagar = neto RD + parte monotributista. | Dominio |
| RN-LIQ-17 | Costo laboral = base de cálculo + contribuciones + ajustes netos. | Dominio |
| RN-LIQ-18 | Cada rubro se redondea half-up a centavos. Los totales son sumas de rubros ya redondeados. | Dominio |

### Reglas de alertas y de estados

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-19 | Queda **bloqueada** la línea sin categoría o precio, sin horas en la modalidad horaria, sin CUIT/CUIL, sin CBU ni alias, o con faltas pendientes de revisión en el período. | Dominio |
| RN-LIQ-20 | Queda **con advertencia** la línea con neto negativo, la del empleado dado de baja en el período y la de un precio cambiado dentro del período. | Dominio |
| RN-LIQ-21 | Los datos de la línea se congelan al generar. No cambian si después cambian el precio, la categoría o la forma de pago. | Dominio |
| RN-LIQ-22 | En borrador se puede regenerar. Regenerar reemplaza las líneas calculadas y conserva los ajustes manuales de los empleados que siguen en la planilla. | Dominio |
| RN-LIQ-23 | Solo se envía a Finanzas una planilla sin líneas bloqueadas. | Dominio |
| RN-LIQ-24 | Enviada a Finanzas es de solo lectura, salvo devolver o confirmar el pago. Devolver exige motivo. | Dominio |
| RN-LIQ-25 | Pagada es inmutable. Sus líneas no se modifican ni se borran. Una corrección es un ajuste en el período siguiente. | Dominio, Base |

### Reglas de horas trabajadas y recargos (M2.3)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-26 | Cada empresa configura recargos por tipo de día —hábil, sábado, domingo y feriado— con vigencia y tasa en milésimas de punto. La clasificación de las horas adicionales es por fecha y minuto: domingo y feriado son `FERIADO`/`DOMINGO`; el sábado antes de las 13:00 es hábil y desde las 13:00 es sábado. Los valores iniciales son los del art. 201 de la LCT 20.744 (50 % hábil; 100 % sábado desde las 13:00, domingo y feriado), con advertencia de validación por el contador. | Dominio, Base, Caso de uso |
| RN-LIQ-27 | La propuesta es una estimación desde el horario dentro de las fechas activas, las vacaciones aprobadas y los feriados. Las vacaciones aprobadas mantienen las horas programadas pagables; un feriado con jornada también las mantiene y clasifica como feriado, mientras que una excepción de feriado sin jornada no suma minutos programados. Sin fichadas, no acredita asistencia real. **TK-103 (ronda 2): una fecha que figura en el calendario de la empresa (feriado nacional o día no laborable) nunca es pagable por la jornada normal**: sus minutos pagables son los confirmados atribuidos a esa fecha (0 si confirmada sin trabajo o sin confirmar), el calendario prevalece sobre vacaciones y faltas, y un adicional de esa fecha tampoco acredita trabajo en la propuesta; el motivo de no pagable lo dice según el caso («FERIADO: se paga aparte», «FERIADO TRABAJADO: solo cuentan los tramos confirmados», «DÍA NO LABORABLE sin trabajo confirmado», «Confirmación de feriado no visible» cuando el actor no puede leer confirmaciones —nunca se simula trabajo con el horario—). Así la base horaria no se paga dos veces junto a RN-LIQ-52 a RN-LIQ-55. Las excepciones de horario que marcaban feriado sin día en el calendario conservan este tratamiento (RN-HOR-08). | Dominio, Caso de uso |
| RN-LIQ-28 | Solo mantiene horas pagables la falta justificada o la de un tipo que no descuenta. La falta pendiente o injustificada que descuenta quita las horas; no se descuenta dos veces porque la propuesta parte de minutos programados menos ese efecto una sola vez. | Dominio |
| RN-LIQ-29 | Las duraciones se calculan en minutos enteros y se expresan en horas decimales exactas (minutos ÷ 60), sin redondear a cuartos ni a horas enteras. Los importes se redondean una vez por rubro a centavos half-up (RN-LIQ-18). | Dominio |
| RN-LIQ-30 | Confirmar o corregir una carga exige motivo y deja autor y fecha auditados. Un recálculo no sobrescribe lo guardado: si la propuesta cambió, la carga queda marcada como desfasada y conserva propuesta y corrección por separado. | Caso de uso, Base |
| RN-LIQ-31 | Cero horas confirmadas es un estado distinto de pendiente. Los estados son `PENDIENTE`, `CONFIRMADA`, `CORREGIDA` y `SIN_HORARIO_MANUAL`; este último conserva la carga manual con su origen marcado. | Dominio, Caso de uso |
| RN-LIQ-32 | Si el período tiene planilla `PAGADA`, sus horas quedan congeladas y no se editan. La propuesta de M2.3 no reemplaza por sí sola la carga confirmada que consume RN-LIQ-10; su entrada monetaria a la planilla se define en M4.1/M4.2. | Base |

### Reglas de conceptos y presentismo (M4.1 y M4.2, aprobadas para implementar)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-33 | Un concepto se asigna por empleado o por categoría; el alta en el catálogo no lo aplica automáticamente a nadie. Cada asignación y cada valor rigen por vigencia, sin solapamientos. | Caso de uso, Base |
| RN-LIQ-34 | Cada vigencia de concepto define etapa de aplicación (bruto o neto), base porcentual, forma (monto fijo en centavos o porcentaje en milésimas) y orden de aplicación. El código es único por empresa. | Dominio, Base |
| RN-LIQ-35 | La base elegida es la remuneración bruta sin faltas, la remuneración bruta con faltas o el salario básico. La base se resuelve antes de aplicar ese concepto, según el orden configurado; nunca incluye el propio concepto. | Dominio |
| RN-LIQ-36 | La etapa bruta actúa antes de aportes y contribuciones; la etapa neta actúa después y no alimenta su base. Los aportes y contribuciones actuales preservan su semántica: solo se calculan sobre la parte en relación de dependencia (RN-LIQ-14). El tratamiento de cada parte, RD o monotributista, queda congelado con el valor y la regla en la línea. | Dominio, Base |
| RN-LIQ-37 | El orden de aplicación es configurable por concepto. Una planilla pagada conserva importe, base, etapa, orden y vigencia usados; una tasa o regla histórica no se modifica. | Dominio, Base |
| RN-LIQ-38 | El presentismo se configura por categoría y vigencia —accesible desde el detalle de la categoría— como monto fijo o como porcentaje sobre el salario básico o sobre el bruto, mostrando un ejemplo de cálculo antes de guardar. Desde TK-67 la vigencia nueva guarda además el efecto ante las faltas computables (pérdida total, o prorrateo por días o por horas) y el criterio aplicado. Las vigencias guardadas antes de TK-67 conservan el criterio anterior y no cambian de comportamiento hasta que se programe una vigencia nueva. | Caso de uso, Base |
| RN-LIQ-39 | En el borrador, la propuesta de presentismo por empleado muestra la regla usada, el premio completo, las faltas computadas por estado (injustificadas, justificadas y pendientes), las incidencias confirmadas cuando el prorrateo es por horas, el importe sugerido y el estado. Ninguna propuesta pendiente se suma sola: la persona autorizada aplica la reducción sugerida o la rechaza y paga el premio íntegro, puede revertir mientras esté en borrador y la decisión queda auditada. | Caso de uso, Base |
| RN-LIQ-40 | Con el criterio anterior, una falta injustificada elimina el presentismo del período y las justificadas o pendientes lo prorratean por días trabajados sobre días programados. Con el criterio confirmado (TK-67), la injustificada computa según el efecto configurado (pérdida total, o prorrateo por días u horas); la justificada no reduce; la pendiente no resta sola. Al prorratear por horas también restan las tardanzas y salidas anticipadas confirmadas del período, y si no hay minutos programados el prorrateo por horas no aplica y rige el de días. | Dominio |
| RN-LIQ-41 | Una propuesta de presentismo pendiente bloquea el envío a Finanzas. Cuando además reduce el premio frente al completo, tiene faltas pendientes o volvió a pendiente tras un recálculo, exige revisión: la fila muestra «Revisar presentismo» sin abrir el desglose y el envío no procede hasta resolverla. Al recalcular, la decisión se conserva si no cambiaron sus datos relevantes (regla, importe, premio completo y faltas pendientes); el pago íntegro se conserva mientras el premio completo no cambie. Si cambia el importe, el premio completo o la elegibilidad, vuelve a pendiente con aviso. | Caso de uso, Base |

### Reglas de horas extra (TK-67, ADR 0022)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-42 | Cada categoría tiene, por vigencia, **un solo criterio** de horas extra —diario o mensual, excluyentes— con su umbral en minutos editable (diario: 0 a 1440 por fecha; mensual: 0 a 44640 por período) e historial sin solapamientos. El divisor de horas solo existe en categorías de modalidad mensual; es propio de la categoría e independiente del umbral. Una categoría horaria no lleva divisor, porque su precio ya es por hora. | Dominio, Base, Caso de uso |
| RN-LIQ-43 | Solo computa **trabajo efectivo**: los minutos pagables no trabajados (vacaciones aprobadas, feriados sin jornada, días de falta) no cuentan para ningún umbral, diario ni mensual. La propuesta sigue siendo una estimación desde el horario y los datos registrados; sin fichadas no acredita asistencia real. | Dominio |
| RN-LIQ-44 | El excedente se atribuye **cronológicamente** desde que se cruza el umbral, y cada minuto excedente toma el recargo de su fecha y franja (RN-LIQ-26). El criterio diario exige el trabajo efectivo detallado por día y franja: con solo un total mensual no se clasifica ninguna extra diaria. Los minutos sin detalle de horario solo se clasifican con el criterio mensual, con la clase de su fecha, después de los tramos con reloj de ese día. | Dominio |
| RN-LIQ-45 | Valor hora de la extra: en modalidad horaria, el precio por hora de la categoría; en mensual, el básico dividido por el divisor configurable de la categoría (RN-LIQ-42), independiente del umbral. El importe se calcula por tipo de recargo y se redondea una sola vez por rubro (RN-LIQ-18), sin redondear dos veces el valor hora mensual. | Dominio |
| RN-LIQ-46 | Las horas extra confirmadas se pagan en la planilla como detalle separado por recargo (horas extra, valor base, recargo vigente e importe), sin pagar dos veces minutos ya remunerados en la jornada normal. Recalcular no duplica el importe y una planilla pagada conserva horas, recargos e importes usados (RN-LIQ-21 y RN-LIQ-25). El detalle físico de esa liquidación se fija en la migración de su ticket de integración, sin alterar esta regla. | Dominio, Caso de uso |

### Feriados y jornada nocturna (TK-68)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-47 | En el calendario de cada empresa se registra como máximo una entrada por fecha, distinguiendo feriado nacional de día no laborable. Trabajar un día no laborable no da derecho al adicional de feriado bajo la regla general (art. 167 LCT); su pago, si lo hay, es el porcentaje propio de RN-LIQ-54. Un día no laborable puede llevar la marca «paga si no trabaja» (`paga_si_no_trabaja`), que un feriado nacional nunca admite (check en la base); la decide RRHH al cargarlo o corregirlo (UC-75). | Dominio, Base, Caso de uso |
| RN-LIQ-48 | Solo Administración o RRHH confirman o corrigen los tramos efectivamente trabajados por un empleado en un feriado nacional o en un día no laborable (TK-103). La jornada prevista no constituye confirmación. La operación exige que el empleado pertenezca a la empresa y estuviera activo en la fecha; queda auditada. La confirmación puede ser **masiva** (TK-103 ronda 2): dado un día del calendario y una lista de empleados, confirma para cada uno los tramos de su jornada programada ese día sin la excepción del día especial, con motivo obligatorio, en una sola transacción; quien no tiene jornada se informa y se saltea, y quien ya confirmó no se pisa salvo `reemplazar`. | Dominio, Base, Caso de uso |
| RN-LIQ-49 | La categoría puede ampliar la franja nocturna por vigencia. Sin una configuración vigente se utiliza 21:00 a 06:00; una configuración no puede reducir la cobertura de esa franja. | Dominio, Base, Caso de uso |
| RN-LIQ-50 | Se distingue jornada diurna, mixta e íntegramente nocturna a partir de los tramos efectivos. El límite general de la íntegramente nocturna es siete horas, con la salvedad de los horarios rotativos del régimen de trabajo por equipos. En la mixta corresponde reducir ocho minutos por hora nocturna trabajada o liquidar ese exceso como tiempo suplementario (arts. 200 y 201 LCT). | Dominio |

### Pago de días especiales (TK-103, ADR 0034)

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-LIQ-51 | Cada empresa configura, por caso y vigencia, el porcentaje de pago de los días especiales —`FERIADO_TRABAJADO`, `FERIADO_NO_TRABAJADO`, `NO_LABORABLE_TRABAJADO` y `NO_LABORABLE_NO_TRABAJADO`— en milésimas de punto (100 % = 100000), con rango 0..200000, sin solapamientos, con motivo y auditoría (UC-101, permiso `conceptos:administrar`, como los recargos de UC-43). Los valores iniciales se siembran para cada empresa existente y para las nuevas al crearlas: 100 %, 100 %, 0 % y 100 %, con advertencia de validación por el contador. El porcentaje aplicable es el vigente en la fecha del día especial. | Dominio, Base, Caso de uso |
| RN-LIQ-52 | El feriado nacional **trabajado** (tramos confirmados por UC-76) paga **solo el adicional**: valor hora × horas confirmadas atribuidas a la fecha del feriado (el tramo que cruza medianoche aporta solo hasta las 24:00, por `segmentosDeTramoEfectivo`; la parte posterior pertenece a la fecha siguiente y rige su propia confirmación si también es feriado) × porcentaje `FERIADO_TRABAJADO` vigente en esa fecha. El valor hora es el de RN-LIQ-45: precio por hora en horaria; básico ÷ divisor de la categoría en mensual. Sin divisor configurado, el adicional **no se calcula** y la línea queda con advertencia: nunca se inventa un divisor. | Dominio, Caso de uso |
| RN-LIQ-53 | El feriado nacional **no trabajado** (sin confirmación con tramos, o confirmada sin trabajo) de un empleado de modalidad **horaria** paga las horas que tenía programadas ese día según su horario —jornada semanal/mensual **sin** la excepción de feriado, o sea lo que hubiera trabajado— × precio por hora × porcentaje `FERIADO_NO_TRABAJADO`. Al mensual no se le agrega nada ni se le descuenta: ya está en el sueldo. En la propuesta de UC-29 esa fecha queda en 0 pagables por la jornada normal (RN-LIQ-27), así el rubro es la única vez que esas horas se pagan. | Dominio, Caso de uso |
| RN-LIQ-54 | El **día no laborable**: la marca «paga si no trabaja» solo puede valer en este tipo (check en la base) y la decide RRHH por día en UC-75, también en las funciones MCP del calendario. **Trabajado** (confirmación extendida de UC-76): solo el adicional al porcentaje `NO_LABORABLE_TRABAJADO` —con el inicial de 0 % el importe es cero y no se genera detalle—. **No trabajado** y con marca: la modalidad horaria cobra lo programado sin la excepción × precio × `NO_LABORABLE_NO_TRABAJADO`; sin marca no cobra nada. Al mensual nunca se le descuenta. En la propuesta de UC-29 la fecha queda en 0 pagables salvo tramos confirmados (RN-LIQ-27), igual que el feriado. Los minutos confirmados de un día especial **no** cobran además el recargo FERIADO como horas extra ni como adicionales: quedan fuera del trabajo efectivo de RN-LIQ-42 a RN-LIQ-46 en la generación y en la vista de horas extra (la misma exclusión que la vista nocturna de TK-68 ya aplicaba a su serie efectiva). | Dominio, Base, Caso de uso |
| RN-LIQ-55 | Al generar o recalcular el borrador, el pago entra a la planilla como **detalle separado por caso** (horas, valor hora base, porcentaje aplicado e importe), congelado en la línea (RN-LIQ-21), con el patrón de conceptos fijos de etapa BRUTO de las horas extra (UC-74): suma al bruto, el redondeo es half-up a centavos una vez por rubro (RN-LIQ-18) y recalcular no duplica; la pagada conserva lo usado (RN-LIQ-25). | Dominio, Caso de uso, Base |

La LCT (arts. 166 a 168) dispone, para el feriado nacional trabajado, la remuneración normal más una suma igual; el feriado no trabajado tiene su propio régimen y el día no laborable trabajado no lleva ese adicional bajo la regla general. La liquidación identifica lo ya incluido en el sueldo base pagando solo el adicional en los casos trabajados. Queda pendiente validar con RRHH los convenios aplicables y el criterio de jornada mixta (RN-LIQ-50).

**Taxonomía de tipos (TK-26, decisión de implementación):** `tipo_concepto` se amplía con `BONIFICACION` y `DESCUENTO`, que expresan el sentido suma/resta de los conceptos configurables de M4.1 en la etapa bruto o neto. La taxonomía ya existía en `tipo_detalle` (las líneas distinguen bonificaciones y descuentos de aportes y contribuciones) y los conceptos configurables necesitan ese sentido; no se crea una taxonomía nueva. `APORTE` y `CONTRIBUCION` preservan su semántica vigente (RN-LIQ-14: porcentaje sobre la parte en relación de dependencia) y no usan etapa, base ni forma. Los códigos de error nuevos de UC-28 son: `LIQ-CONCEPTO-DUPLICADO`, `LIQ-CONCEPTO-CODIGO-REQUERIDO`, `LIQ-CONCEPTO-NOMBRE-REQUERIDO`, `LIQ-CONCEPTO-ETAPA-REQUERIDA`, `LIQ-CONCEPTO-BASE-REQUERIDA`, `LIQ-CONCEPTO-FORMA-REQUERIDA`, `LIQ-CONCEPTO-MONTO-INVALIDO`, `LIQ-CONCEPTO-ORDEN-INVALIDO`, `LIQ-CONCEPTO-ALCANCE-INVALIDO`, `LIQ-ASIGNACION-INVALIDA` y `LIQ-ASIGNACION-SOLAPADA`.

### Operaciones del módulo

| Operación | UC | Permiso | Garantías y errores |
|---|---|---|---|
| Gestionar conceptos y tasas | UC-28 | `conceptos:administrar` | M4.1 amplía el alcance por empleado/categoría, la etapa, la base, la forma fija o porcentual y el orden (RN-LIQ-33 a RN-LIQ-37). `TASA-VIGENCIA-SOLAPADA`, `LIQ-TASA-VALOR-INVALIDO`, `LIQ-TASA-VIGENCIA-INVALIDA`, `LIQ-CONCEPTO-NO-ENCONTRADO`, `LIQ-CONCEPTO-DUPLICADO`, `LIQ-CONCEPTO-CODIGO-REQUERIDO`, `LIQ-CONCEPTO-NOMBRE-REQUERIDO`, `LIQ-CONCEPTO-ETAPA-REQUERIDA`, `LIQ-CONCEPTO-BASE-REQUERIDA`, `LIQ-CONCEPTO-FORMA-REQUERIDA`, `LIQ-CONCEPTO-MONTO-INVALIDO`, `LIQ-CONCEPTO-ORDEN-INVALIDO`, `LIQ-CONCEPTO-ALCANCE-INVALIDO`, `LIQ-ASIGNACION-INVALIDA`, `LIQ-ASIGNACION-SOLAPADA` |
| Cargar horas trabajadas | UC-29 | `horas:cargar` | Propuesta estimada, confirmación y corrección con motivo y auditoría; cero confirmado ≠ pendiente y período pagado congelado (RN-LIQ-26 a RN-LIQ-32). Cuando la categoría tiene criterio de horas extra vigente, la propuesta distingue horas normales de extra por fecha y recargo (RN-LIQ-42 a RN-LIQ-45); con criterio diario y sin detalle por día lo avisa en vez de clasificar. Un jefe carga solo su unidad. `LIQ-HORAS-INVALIDAS`, `LIQ-PERIODO-INVALIDO`, `LIQ-EMPRESA-INVALIDA`, `LIQ-MOTIVO-REQUERIDO`, `LIQ-PERIODO-PAGADO` |
| Configurar recargos de horas | UC-43 | `conceptos:administrar` | Recargos por empresa, tipo de día y vigencia en milésimas (RN-LIQ-26). |
| Configurar presentismo por categoría | UC-45 | `conceptos:administrar` | Monto fijo o porcentaje sobre salario básico/bruto, por categoría y vigencia, con ejemplo previo. TK-67: la vigencia nueva elige efecto (pérdida total o prorrateo por días u horas) y rige con el criterio confirmado; la anterior conserva su criterio (RN-LIQ-38). Accesible desde el detalle de la categoría. |
| Decidir presentismo en borrador | UC-46 | `planilla:generar` | «Revisar presentismo» visible en la fila cuando la propuesta pendiente reduce el premio, tiene faltas pendientes o volvió a pendiente; aplicar la reducción o rechazarla y pagar el premio íntegro, revertible en borrador y auditado; la revisión obligatoria pendiente bloquea el envío (RN-LIQ-39 a RN-LIQ-41). `LIQ-PRESENTISMO-PENDIENTE`, `LIQ-PRESENTISMO-NO-ENCONTRADO`, `LIQ-PRESENTISMO-ESTADO-INVALIDO`, `LIQ-PRESENTISMO-VALOR-INVALIDO`, `LIQ-PRESENTISMO-VIGENCIA-INVALIDA`, `LIQ-PRESENTISMO-VIGENCIA-SOLAPADA` |
| Configurar horas extra por categoría | UC-73 | `categorias:administrar` | Un criterio por vigencia —diario o mensual, excluyentes— con umbral en minutos e historial sin solapamientos; el divisor de horas solo en modalidad mensual e independiente del umbral (RN-LIQ-42, ADR 0022). Desde el detalle de la categoría, con vigencia y motivo. `LIQ-HORAS-EXTRA-VALOR-INVALIDO`, `LIQ-HORAS-EXTRA-ALCANCE-INVALIDO`, `LIQ-HORAS-EXTRA-VIGENCIA-INVALIDA` |
| Liquidar horas extra en la planilla | UC-74 | `planilla:generar` | Al generar o recalcular el borrador, las horas extra confirmadas entran como detalle separado por recargo (horas, valor base, recargo e importe), sin doble pago de minutos ya remunerados; recalcular no duplica y la pagada lo conserva (RN-LIQ-42 a RN-LIQ-46). Su detalle físico se fija en la migración de integración (ver DER §7). |
| Cargar calendario de feriados | UC-75 | `feriados:administrar` | Administración y RRHH. Una entrada por empresa y fecha, con tipo de día explícito y, en un día no laborable, la marca «paga si no trabaja» (TK-103). Si tiene confirmaciones, admite corregir el nombre pero no cambiar el tipo ni eliminar la entrada (RN-LIQ-47). |
| Confirmar trabajo en un feriado | UC-76 | `feriados:administrar` | Administración y RRHH. Registra o corrige tramos efectivos y audita la operación, en un feriado nacional o en un día no laborable (TK-103). Una confirmación sin tramos significa que el empleado no trabajó; es distinta de no haber confirmado el día (RN-LIQ-48). Incluye la confirmación masiva de la jornada programada (sin la excepción del día) para una lista de empleados, en una transacción, con `reemplazar` para pisar confirmaciones previas (TK-103 ronda 2). |
| Configurar porcentajes de pago de días especiales | UC-101 | `conceptos:administrar` | TK-103 (ADR 0034). Porcentaje por empresa, caso y vigencia en milésimas (0..200000), sin solapamientos, con motivo y advertencia de validación por el contador; siembra inicial 100 % / 100 % / 0 % / 100 % (RN-LIQ-51). `FER-PAGO-CASO-INVALIDO`, `FER-PAGO-PORCENTAJE-INVALIDO`, `FER-PAGO-VIGENCIA-INVALIDA`, `FER-PAGO-VIGENCIA-SOLAPADA` |
| Importar feriados del año | UC-102 | `feriados:administrar` | TK-103. Previsualiza desde la fuente externa (puerto `FuenteFeriados`; adaptador HTTP contra la API pública configurable por `FERIADOS_API_URL`) marcando las fechas ya cargadas, e importa solo las seleccionadas que no existen, en una transacción auditada. `inamovible`/`trasladable` → feriado nacional, `puente` → día no laborable, otro tipo se ignora con aviso. `FER-IMPORTACION-ANIO-INVALIDO`, `FER-IMPORTACION-NO-DISPONIBLE` |
| Configurar franja nocturna por categoría | UC-77 | `categorias:administrar` | Cobertura legal por defecto y ampliación por vigencia (RN-LIQ-49). |
| Generar o recalcular planilla | UC-30 | `planilla:generar` | Bloquea la planilla mientras calcula. Incluye el detalle de pago de días especiales de RN-LIQ-51 a RN-LIQ-55 (TK-103), con la advertencia `FER-PAGO-SIN-DIVISOR` cuando un adicional trabajado no se puede derivar. `LIQ-PERIODO-DUPLICADO` |
| Cargar ajustes | UC-31 | `planilla:generar` | Solo en borrador. |
| Enviar planilla a Finanzas | UC-32 | `planilla:enviar` | `LIQ-LINEAS-BLOQUEADAS`, `LIQ-TRANSICION-INVALIDA` |
| Devolver planilla | UC-33 | `planilla:devolver` | `LIQ-MOTIVO-REQUERIDO` |
| Confirmar pago | UC-34 | `planilla:pagar` | Desde aquí la planilla es inmutable. `LIQ-TRANSICION-INVALIDA` |
| Exportar planilla | UC-35 | `planilla:leer` | Solo enviadas o pagadas. |

### Puertos

```ts
interface PlanillaRepository {
  guardar(planilla: Planilla): Promise<void>;      // reemplaza sus líneas y detalles
  porId(id: PlanillaId): Promise<Planilla | null>;
  bloquear(id: PlanillaId): Promise<Planilla | null>;
  porPeriodo(periodoId: PeriodoId): Promise<Planilla | null>;
}

interface ConceptoRepository {
  guardar(concepto: Concepto): Promise<void>;
  todos(empresaId: EmpresaId): Promise<Concepto[]>;
}

interface FormaPagoRepository {
  todas(empresaId: EmpresaId): Promise<FormaPago[]>;
}

/** Datos de lectura que el cálculo necesita de otros contextos. */
interface FuenteDeDatosDeLiquidacion {
  datosParaLiquidar(periodo: PeriodoLiquidacion): Promise<DatosParaLiquidar[]>;
  periodoPagadoHasta(): Promise<PeriodoLiquidacion | null>;
}
```

Cálculo puro y lectura de configuración de horas extra (TK-67), sin base:

```ts
// Clasifica el trabajo efectivo por encima del umbral y lo valora por recargo (RN-LIQ-42 a RN-LIQ-46).
calcularHorasExtra(entrada: EntradaHorasExtra): ResultadoHorasExtra
// La configuración de una categoría vigente en una fecha, desde su historial ya cargado.
configuracionHorasExtraVigenteEn(historial, fecha)
```

Pago de días especiales e importación (TK-103), sin base:

```ts
// Calcula el pago por caso de los días especiales de un empleado (RN-LIQ-52 a RN-LIQ-55):
// horas confirmadas atribuidas o programadas sin la excepción, valor hora por modalidad
// (RN-LIQ-45) y porcentaje vigente en cada fecha; sin divisor devuelve la advertencia.
calcularPagoDiasEspeciales(entrada: EntradaPagoDiasEspeciales): ResultadoPagoDiasEspeciales
// Conceptos fijos de etapa BRUTO que congelan ese detalle en la línea, uno por rubro.
conceptosPagoDiasEspecialesEtapa(calculo)

// Puerto de la fuente externa de feriados del año (UC-102); el adaptador HTTP vive en infraestructura.
interface FuenteFeriados {
  obtener(anio: number): Promise<{ dias: DiaExternoFeriado[]; avisos: string[] }>;
}
```

### Reglas de recibos (TK-74, ADR 0030)

| Regla | Texto | Dónde rige |
|---|---|---|
| RN-REC-01 | El recibo emitido contiene el mínimo del art. 138: empleador (razón social o nombre) y su CUIT, trabajador y su CUIT/CUIL, legajo, categoría, fecha de ingreso, período y fecha de pago, conceptos con tipo y totales, y neto a pagar. Sin ese contenido completo no se emite ni se descarga el PDF. | Dominio, Base |
| RN-REC-02 | La emisión (`recibos:emitir`) congela el snapshot exacto del recibo con su huella SHA-256 y una versión por línea pagada. Reemitir sin cambios devuelve la versión vigente; si el contenido cambió, crea la siguiente versión. La planilla pagada nunca se modifica (ADR 0003). | Caso de uso, Base |
| RN-REC-03 | Toda entrega queda evidenciada una sola vez por medio: la descarga web registra entrega con lectura (`LECTURA_WEB`) y RRHH registra correo o papel con modalidad de firma (`SIN_FIRMA`/`ESCRITA`) e incidencia opcional. El reintento no duplica la evidencia. | Caso de uso, Base |
| RN-REC-04 | El empleado solo accede a sus propias líneas pagadas; cualquier otra devuelve ausencia (404). El exempleado con legajo vinculado conserva ese acceso acotado aunque su membresía ya no esté activa, mientras su cuenta siga activa. | Caso de uso, Base |
| RN-REC-05 | El recibo se genera desde la línea pagada propia (no se importa del estudio) y es identificable por su huella; abrirlo y descargarlo no exige firma previa. | Caso de uso, Base |

Operaciones del módulo: consultar mis recibos (UC-38, `planilla:leer` o legajo vinculado), emitir o reemitir (UC-90, `recibos:emitir`), listar líneas emitibles (UC-90, `recibos:emitir`) y registrar entrega manual o web (UC-91, `recibos:emitir` / descarga propia).

### Reglas del reparto mixto y servicios independientes (TK-75, ADR 0031)

| Regla | Texto | Dónde rige |
|---|---|---|
| RN-MIX-01 | La validación de servicio independiente es un registro por empleado con vigencia, fuente obligatoria (del estudio) y validado registrado por RRHH/ADMIN (`personal:escribir`). Una nueva validación cierra la abierta el día previo. | Dominio, Base |
| RN-MIX-02 | Ninguna línea nueva con parte monotributista (mixta o 100 % monotributo) se genera sin validación vigente al inicio del período: la generación la bloquea indicando los legajos dudosos. La dependencia pura nunca la exige. | Dominio, Base |
| RN-MIX-03 | El pago de un servicio independiente validado va por el circuito separado (`pagos_servicio_independiente`): fecha, importe en centavos y comprobante (tipo y número) obligatorios, sin aportes ni contribuciones y fuera de la planilla de sueldos. Sin validación vigente en su fecha, no se registra. | Caso de uso, Base |
| RN-MIX-04 | El legajo con forma de pago con parte monotributista y sin validación vigente muestra la advertencia del caso dudoso (forma, porcentaje y estado), sin bloquear su operatoria general. | Caso de uso, Base |
| RN-MIX-05 | Las líneas históricas conservan sus porcentajes congelados: nada se reclasifica ni se reescribe. La trazabilidad de una planilla vieja se conserva aunque hoy el legajo esté validado o no. | Base |

Operaciones del módulo: registrar la validación (UC-92, `personal:escribir`), registrar y listar pagos de servicios (UC-93, `servicios:registrar`/`servicios:leer`).

### Reglas de conciliación con el estudio (TK-76, ADR 0032)

| Regla | Texto | Dónde rige |
|---|---|---|
| RN-CON-01 | La exportación para el estudio es versionada por empresa y período: un CSV v1 con CUIT de empresa, período, legajo y conceptos en centavos. Cada contenido distinto crea la versión siguiente con su huella SHA-256; reexportar sin cambios devuelve la versión vigente. Los totales se controlan contra la planilla antes de registrar. | Dominio, Base |
| RN-CON-02 | La importación de resultados es idempotente por huella del archivo y atómica: el archivo completo se valida (encabezado v1, empresa y período coincidentes con la empresa activa, legajos existentes en la planilla) o no entra nada. Reimportar el mismo archivo no duplica. | Dominio, Base |
| RN-CON-03 | Cada línea queda `CONCILIADO` solo con resultado `OK` y neto oficial exactamente igual al del sistema; en otro caso `DIFERENCIA` (con su monto y constancia) o `RECHAZADO`, siempre visibles en el resumen del período. | Dominio, Base |
| RN-CON-04 | La diferencia sobre una planilla pagada se registra como rectificativa (importe y motivo auditados) sin sobrescribir el cierre; sobre una no pagada, la corrección sigue el flujo de ajustes vigente y la diferencia queda visible hasta conciliar. | Caso de uso, Base |

Operaciones del módulo: exportar para el estudio (UC-94, `conciliacion:exportar`), importar resultados (UC-95, `conciliacion:importar`), consultar el resumen de conciliación (UC-96, `conciliacion:exportar` o `conciliacion:importar`) y registrar rectificativas (UC-96, `conciliacion:importar`).

### Reglas del vínculo y el legajo (TK-77, ADR 0033)

| Regla | Texto | Dónde rige |
|---|---|---|
| RN-LEG-01 | Cada legajo tiene un historial de vínculos (desde/hasta por tramo trabajado). La antigüedad reconocida suma los días de los vínculos cerrados solo si el reingreso ocurre dentro de los 2 años del último cese (art. 18, texto actualizado); vencido ese plazo no computa. La fecha de ingreso vigente no se sustituye por la antigüedad. | Dominio, Base |
| RN-LEG-02 | El período de prueba base es de 6 meses desde el ingreso (art. 92 bis, ampliable por convenio) y su fin queda registrado en el legajo. El reingreso con el mismo empleador no abre un período de prueba nuevo. | Dominio, Base |
| RN-LEG-03 | Toda alta nace `PENDIENTE` de registración ante ARCA (art. 52); RRHH guarda la constancia (`REGISTRADA` con número y fecha). Sin constancia, el alta figura en la lista de pendientes. | Caso de uso, Base |
| RN-LEG-04 | El reingreso reactiva el mismo legajo (nunca se crea otro ni se borra el anterior): exige fecha posterior al egreso, unidad y categoría vigentes, cierra la membresía operativa anterior sin reactivarla y abre un vínculo nuevo. | Caso de uso, Base |
| RN-LEG-05 | Los certificados del egreso (trabajo, seguridad social, capacitaciones o completo) se entregan dentro de los 45 días hábiles del cese (art. 80), por sede, canal digital fehaciente o sitio de ARCA, con evidencia registrada. La entrega posterior a la baja no reactiva permisos operativos. | Caso de uso, Base |
| RN-LEG-06 | RRHH tiene una lista de pendientes con plazos: altas sin registrar (con su fin de prueba) y certificados sin entregar (con vencimiento y días hábiles restantes o de mora). | Caso de uso, Base |

Operaciones del módulo: registrar el reingreso (UC-97, `personal:escribir`), guardar la constancia de registración (UC-98, `personal:escribir`), registrar la entrega de certificados (UC-99, `personal:escribir`) y consultar los pendientes del legajo (UC-100, `personal:escribir`).

## 9. Indicadores

No tiene agregados. Son definiciones de lectura que la base calcula. Las vistas están en `03-der.md`.

| Indicador | Fórmula | Requiere |
|---|---|---|
| Masa salarial | Suma del costo laboral del grupo en el período | `reportes:sueldos` |
| Masa salarial por forma de pago | Parte RD y parte monotributista, por separado y su proporción | `reportes:sueldos` |
| Sueldo medio y mediano por categoría | Media y mediana del neto a pagar de las líneas del grupo | `reportes:sueldos` |
| Variación de la masa salarial | Masa del período menos masa del período anterior, sobre la masa anterior | `reportes:sueldos` |
| Tasa de ausentismo | Días de falta ÷ días esperados del grupo en el período | `reportes:disciplina` |
| Faltas justificadas | Faltas justificadas ÷ faltas del período | `reportes:disciplina` |
| Faltas por tipo | Cantidad y días de falta por tipo de falta | `reportes:disciplina` |
| Índice de riesgo disciplinario | Suma de los pesos de las sanciones vigentes ÷ cantidad de empleados del grupo | `reportes:disciplina` |
| Sanciones por nivel | Cantidad de sanciones del período por nivel, y cuántas siguen vigentes | `reportes:disciplina` |
| Empleados en riesgo | Empleados con una cantidad de sanciones vigentes igual o mayor que el umbral | `reportes:disciplina` |
| Vacaciones pendientes | Días de los saldos que aún no se gozaron, por antigüedad del saldo | `reportes:vacaciones` |
| Vacaciones programadas | Días aprobados con fecha de inicio futura en los próximos 90 días | `reportes:vacaciones` |

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-KPI-01 | Los indicadores de sueldos usan solo planillas pagadas. | Base (vistas) |
| RN-KPI-02 | El grupo de un empleado es su unidad de negocio vigente en la fecha del hecho. En las líneas de planilla, la unidad congelada en la línea. | Base (vistas) |
| RN-KPI-03 | El riesgo disciplinario cuenta solo sanciones vigentes. La tendencia cuenta todas por fecha de aplicación. | Base (vistas) |
| RN-KPI-04 | Los grupos con menos empleados que el umbral no muestran importes de sueldos. | Caso de uso |
| RN-KPI-05 | Cada usuario ve solo los grupos dentro de su alcance. | Base (RLS) |

## 10. Auditoría

| Código | Regla | Se hace cumplir en |
|---|---|---|
| RN-AUD-01 | La auditoría solo se agrega. Nadie la modifica ni la borra. | Base |
| RN-AUD-02 | Se auditan los cambios de precios, tasas y recargos y porcentajes de días especiales, categorías, asignaciones, legajos, horarios, cargas y correcciones de horas, calendario de feriados con sus confirmaciones e importaciones, grupos de cobertura, decisiones de presentismo, el alta y la anulación de sanciones, los cambios de estado de faltas y vacaciones, el envío, la devolución y el pago de planillas y los cambios de usuarios y permisos. | Base (triggers) |

## 11. Mapa de trazabilidad

| Requisito | Reglas | Casos de uso |
|---|---|---|
| Perfiles de usuario | RN-AUT-01 a 09 | UC-02 a UC-05, UC-15 |
| Doble factor con app autenticadora | RN-AUT-17 a 22 | UC-65 a UC-72 |
| Personal con toda su información | RN-EMP-01 a 12 | UC-06 a UC-09, UC-13, UC-14 |
| Horarios por empleado | RN-HOR-01 a 10 | UC-41, UC-13 |
| Faltas contra jornada y horas adicionales | RN-FAL-11 a 13, RN-HOR-11 a 12 | UC-19, UC-42 |
| Horas trabajadas y recargos | RN-LIQ-26 a 32 | UC-29, UC-43 |
| Conceptos por etapa y base | RN-LIQ-33 a 37 | UC-28 |
| Presentismo por categoría, efecto configurable y revisión en borrador (TK-67) | RN-LIQ-38 a 41 | UC-45, UC-46 |
| Horas extra por categoría: criterio diario o mensual, trabajo efectivo y excedente cronológico | RN-LIQ-42 a 46 | UC-73, UC-74 (y la clasificación en UC-29) |
| Pago de días especiales: porcentajes por caso, feriado trabajado/no trabajado, día no laborable con marca e importación anual (TK-103, ADR 0034) | RN-LIQ-51 a 55 | UC-101, UC-102, UC-30, UC-74, UC-75, UC-76 |
| Categorías con sueldo mensual o por hora e historial de importes | RN-CAT-01 a 10 | UC-10 a UC-12 |
| Empresa y unidades de negocio | RN-ORG-01 a 05, RN-EMP-05, RN-EMP-06 | UC-05, UC-09 |
| Vínculo del historial de precios con los pagos | RN-LIQ-07, RN-LIQ-21, RN-CAT-07 | UC-11, UC-30, UC-34 |
| Sanciones con nivel de riesgo | RN-SAN-01 a 08 | UC-16, UC-20, UC-21 |
| Faltas justificadas con certificado | RN-FAL-01 a 10 y RN-FAL-14 (lectura restringida de certificados, TK-72) | UC-17 a UC-19 |
| Vacaciones y cobertura | RN-VAC-01 a 16 | UC-22 a UC-27, UC-44 |
| Planilla para Finanzas con formas de pago | RN-LIQ-01 a 55 | UC-28 a UC-35, UC-43, UC-45, UC-46, UC-73, UC-74, UC-101, UC-102 |
| Indicadores generales y por subgrupo | RN-KPI-01 a 05 | UC-36, UC-37 |
