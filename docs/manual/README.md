# Manual de usuario

Esta guía explica cómo usar RRHH desde el navegador. La disponibilidad de pantallas y acciones depende de la empresa activa, el perfil, los permisos y el alcance. Si una opción no aparece, no significa necesariamente que falte: consultá a quien administra los usuarios.

Para consultar **cada campo, valores aceptados y botones**, abrí la [referencia detallada de pantallas](pantallas.md). Esta guía explica los recorridos; la referencia complementa cada módulo.

El [índice de cobertura por pantalla](cobertura.md) indica los campos, acciones y sección de referencia para cada ruta implementada.

Las [capturas de pantalla](capturas.md) muestran cada módulo sobre una instalación de demostración con datos ficticios, con la ruta y el estado de cada imagen.

Las direcciones entre paréntesis identifican cada pantalla. En las rutas con `[id]`, `[lineaId]` o `[periodo]` se llega desde un registro existente; no es necesario escribir esos valores.

## Índice

1. [Acceso y navegación](#acceso-y-navegación)
2. [Inicio e indicadores](#inicio-e-indicadores)
3. [Personal](#personal)
4. [Disciplina](#disciplina)
5. [Vacaciones](#vacaciones)
6. [Liquidación](#liquidación)
7. [Equipos](#equipos)
8. [Administración](#administración)
9. [Mi perfil y recibos](#mi-perfil-y-recibos)
10. [Plataforma](#plataforma)
11. [Preguntas frecuentes](#preguntas-frecuentes)

## Acceso y navegación

### Quién puede hacer qué

| Perfil o función | Uso habitual |
|---|---|
| Super admin | Administra empresas desde la plataforma; no trabaja sobre sus datos internos. |
| Admin | Configura y administra su empresa. |
| RRHH | Administra personal, disciplina, vacaciones y preparación de planillas. |
| Finanzas | Consulta, devuelve o paga planillas y administra conceptos y tasas. |
| Jefe de unidad | Gestiona disciplina, horas y vacaciones dentro de las unidades asignadas. |
| Empleado | Consulta sus propios datos, faltas y recibos y solicita vacaciones. |

Una persona con legajo vinculado puede acceder a sus propios datos además de los permisos de su perfil. Una cuenta puede tener membresías en distintas empresas; el perfil y alcance pueden cambiar entre ellas. Las acciones concretas se verifican para cada operación.

### Ingresar (`/login`)

![Pantalla de acceso](img/acceso.png)

1. Abrí la dirección de la aplicación que te proporcionó tu organización.
2. Completá **Correo** y **Contraseña** y elegí **Entrar**.
3. Si tenés el **doble factor** activo, la pantalla **Verificá tu acceso** (`/login/verificar`) te pide además el código de seis dígitos de tu app autenticadora. Podés marcar **Recordar este dispositivo por 30 días** para no escribirlo de nuevo en este equipo. Si la app no está con vos, elegí **Usar un código de respaldo** e ingresá uno de los códigos que guardaste al activar el doble factor: cada uno sirve una sola vez. Mientras la sesión está pendiente no se puede entrar a ninguna otra pantalla; solo podés completar la verificación o cerrar sesión.
4. Si te invitaron por correo, primero abrí el enlace recibido y establecé tu contraseña.
5. Si no podés ingresar, comprobá el correo y consultá con quien administra usuarios. Una cuenta o membresía inactiva no recupera acceso por cambiar la contraseña.

### Recuperar contraseña (`/auth/recuperar`) y aceptar enlace (`/auth/aceptar`)

![Pantalla para solicitar el restablecimiento de contraseña](img/recuperar.png)

En Acceso elegí **¿Olvidaste tu contraseña?**, ingresá tu correo y seguí el enlace recibido. El mensaje de confirmación no revela si el correo está registrado. El administrador también puede generar un enlace de recuperación desde Usuarios. El enlace sirve para establecer una contraseña nueva; seguí las instrucciones de la pantalla. La contraseña es común a todas tus empresas y cambiarla no reactiva membresías.

### Elegir empresa (`/empresas`)

Si tenés más de una membresía, elegí la empresa en la que vas a trabajar. Desde el encabezado podés cambiar de empresa cuando corresponda. El sistema muestra los datos de una sola empresa a la vez; si falta una empresa esperada, consultá tu invitación y membresía.

### Elementos comunes

- **Barra lateral:** abre las secciones disponibles para tu perfil. El menú puede variar.
- **Encabezado:** identifica la empresa activa y permite navegar según las opciones disponibles.
- **Listados:** buscá o filtrá para encontrar registros. Abrí el nombre o la acción de detalle para ver más información; limpiá los filtros si no aparecen resultados.
- **Formularios:** completá los campos y revisá los mensajes junto a ellos. Guardar aplica los cambios; Cancelar vuelve sin guardarlos.
- **Confirmaciones:** leé las consecuencias antes de confirmar una baja, anulación o pago.
- Las fechas se muestran y se ingresan como **DD/MM/AAAA**, por ejemplo `05/04/2026`: podés escribirlas con la máscara o elegirlas del calendario en español. Los meses y años se eligen como «Marzo 2027».

### Sin permiso (`/sin-permiso`)

La pantalla indica que no podés acceder a esa operación. Verificá la empresa activa y pedí a un administrador que revise tu perfil y alcance; no compartas contraseñas.

## Inicio e indicadores

### Inicio (`/`)

Es el punto de partida después de ingresar. Consultá los resúmenes y pendientes disponibles y seguí los enlaces para ir al módulo correspondiente. El contenido cambia según tus permisos.

### Indicadores (`/indicadores`)

Permite analizar información del personal y liquidación según tu perfil y alcance. Elegí los filtros disponibles, como período o unidad, y compará los resultados. Si no hay información, revisá filtros y datos cargados; algunos indicadores no son visibles para todos los perfiles.

## Personal

### Empleados (`/personal/empleados`)

Buscá por los filtros disponibles y abrí un empleado para consultar su legajo. Con permiso de escritura, elegí **Nuevo empleado**, completá el formulario y guardá. El listado muestra únicamente los registros dentro de tu alcance.

### Alta (`/personal/empleados/nuevo`) y edición (`/personal/empleados/[id]/editar`)

En el alta ingresá nombres, apellido, DNI de ocho dígitos, fecha de ingreso, unidad, categoría y forma de pago. Los datos de contacto y bancarios son opcionales; el CUIT/CUIL, si se carga, lleva 11 dígitos y el CBU, 22. Para conocer cada botón y campo, consultá [alta y edición de empleados](pantallas.md#empleados-alta-edición-y-legajo). Si una identificación ya existe, revisá el registro anterior antes de volver a crearla.

### Legajo (`/personal/empleados/[id]`)

Reúne los datos personales y el historial del empleado, junto con las secciones y acciones habilitadas para tu perfil. Desde aquí se accede a cambios de unidad, categoría y horario, documentos y entregas. Ejemplo: buscá un apellido en Empleados, abrí el registro y consultá su unidad actual.

En la pestaña **Documentos**, Admin y RRHH pueden bloquear la conservación de un archivo con un motivo; mientras el bloqueo esté vigente no puede eliminarse desde la aplicación, y levantarlo también exige motivo. La persona titular vinculada al legajo puede registrar una solicitud de acceso, rectificación o supresión, general o sobre un documento concreto, sin mensajes libres; RRHH la marca atendida y después resuelve el acceso, la corrección o el borrado por el circuito correspondiente.

### Baja (`/personal/empleados/[id]/baja`)

Desde el legajo elegí la baja, ingresá fecha y motivo y revisá antes de confirmar. La baja conserva el legajo y su historial; no es lo mismo que borrar al empleado. Si te equivocaste, consultá a RRHH antes de intentar otra operación.

### Cambio de unidad (`/personal/empleados/[id]/cambiar-unidad`)

Elegí la nueva unidad y la fecha de vigencia y guardá. Este cambio forma parte del historial: comprobá la fecha y la unidad antes de confirmar.

### Cambio de categoría (`/personal/empleados/[id]/cambiar-categoria`)

Seleccioná la categoría y su fecha de vigencia. Antes de guardar comprobá que correspondan al empleado y que la categoría esté disponible.

### Horario (`/personal/empleados/[id]/horario`)

Consultá o configurá la vigencia y las reglas de horario del empleado. Un empleado sin horario puede requerir carga manual de horas. Revisá días y fechas antes de guardar: el horario sirve para proponer horas y evaluar la jornada.

### Categorías (`/personal/categorias`)

El listado permite buscar y consultar categorías; con permiso de administración se pueden agregar, editar o desactivar. Una categoría inactiva conserva su historial y no se asigna a nuevos empleados.

### Nueva categoría (`/personal/categorias/nueva`)

Elegí **Nueva categoría**, completá los datos solicitados y guardá. Revisá modalidad y valores antes de confirmar.

### Detalle (`/personal/categorias/[id]`) y edición (`/personal/categorias/[id]/editar`)

Abrí una categoría para consultar su información y precios vigentes e históricos. **Editar** permite cambiar el nombre y, si está habilitado, corregir el precio vigente. Para un nuevo valor que rija desde otro mes, usá **Agregar nuevo precio** desde el historial e ingresá importe y fecha de vigencia. Una liquidación cerrada conserva los valores que utilizó.

### Horas extra de la categoría (`/personal/categorias/[id]/horas-extra`)

Configurá el criterio de horas extra de la categoría: uno solo por vigencia, diario o mensual, con su umbral en minutos. En modalidad mensual se carga además el divisor de horas, independiente del umbral; en modalidad por hora no lleva divisor. La configuración anterior queda en el historial. Solo el trabajo efectivo cuenta para el umbral: vacaciones, feriados sin jornada y faltas no generan excedente.

## Disciplina

### Faltas (`/disciplina/faltas`)

Buscá faltas y abrí su detalle para consultar o tramitar una justificación. Según permisos, podés registrar una nueva falta. Si no encontrás una, revisá los filtros y el alcance.

### Registrar falta (`/disciplina/faltas/nueva`)

Elegí el empleado y completá fecha, tipo y demás datos solicitados. Revisá la información de jornada antes de guardar. Ejemplo: registrá una ausencia en la fecha correspondiente y luego abrí su detalle para seguir la justificación.

### Detalle de falta (`/disciplina/faltas/[id]`)

Muestra la falta y su situación. Según tu permiso, presentá el justificativo o revisá la justificación. Adjuntá el archivo solicitado cuando corresponda y leé los mensajes de validación antes de enviar. El período de liquidación y el estado pueden restringir las acciones.

```mermaid
flowchart LR
  A[Registrar falta] --> B[Consultar detalle]
  B --> C[Presentar justificación]
  C --> D[Revisar justificación]
```

### Sanciones (`/disciplina/sanciones`) y nueva sanción (`/disciplina/sanciones/nueva`)

El listado permite consultar sanciones. Para registrar una, elegí **Nueva sanción**, seleccioná el empleado, completá los datos y guardá. La anulación, cuando está permitida, requiere motivo y conserva el historial; una sanción no se edita como si nunca hubiera existido.

### Configuración de disciplina (`/disciplina/configuracion`)

Los usuarios autorizados administran los tipos de falta y niveles de sanción. Revisá las opciones vigentes antes de crear o modificar una configuración que será utilizada en nuevos registros.

## Vacaciones

### Solicitudes (`/vacaciones/solicitudes`)

El empleado consulta sus saldos y solicitudes. Un usuario autorizado puede buscar un empleado y elegir **Ver empleado**; quienes aprueban también ven las pestañas **Pendientes**, **Aprobadas** e **Historial**.

Para solicitar: 1) revisá el saldo disponible; 2) completá las fechas y datos solicitados; 3) leé la advertencia de cobertura si aparece; 4) enviá la solicitud. Quien tenga permiso puede revisarla, aprobarla o rechazarla. La cancelación depende del estado, fecha y permiso. La advertencia de cobertura informa, pero no bloquea por sí sola la solicitud o aprobación.

```mermaid
flowchart LR
  A[Consultar saldo] --> B[Solicitar]
  B --> C[Revisar]
  C --> D[Aprobar]
  C --> E[Rechazar]
  B -. Si corresponde .-> F[Cancelar]
  D -. Si corresponde .-> F
```

### Calendario (`/vacaciones/calendario`)

Consultá las vacaciones en el calendario y usá los filtros disponibles para revisar el período y las unidades dentro de tu alcance. Es útil para observar coincidencias antes de organizar una ausencia.

### Configuración (`/vacaciones/configuracion`)

Los usuarios autorizados administran saldos, escala de antigüedad y grupos de cobertura. Antes de calcular saldos verificá el período, los empleados y la escala aplicable; revisá el convenio con la organización.

## Liquidación

### Planillas (`/liquidacion/planillas`)

Buscá el período y abrí su detalle. Las acciones dependen del estado y de tus permisos. RRHH prepara la planilla; Finanzas puede revisarla y confirmar el pago.

### Detalle (`/liquidacion/planillas/[periodo]`)

En un período sin planilla, quien tiene permiso puede generar un borrador. En borrador, revisá las líneas, resolvé datos bloqueantes y decisiones de presentismo, y aplicá ajustes permitidos. Después enviá a Finanzas. Finanzas puede devolverla con motivo para su corrección o confirmar el pago; se puede exportar a Excel cuando está enviada o pagada.

**Importante:** revisá importes y destinatarios antes de confirmar. Una planilla pagada es inmutable; la planilla cerrada conserva los valores utilizados.

```mermaid
flowchart LR
  A[Generar borrador] --> B[Revisar y corregir]
  B --> C[Enviar a Finanzas]
  C -->|Devolver con motivo| B
  C -->|Confirmar pago| D[Pagada]
```

### Horas (`/liquidacion/horas`)

Seleccioná el período y empleado o unidad según corresponda. Revisá las horas propuestas desde el horario, completá las faltantes y confirmá o corregí los valores con el motivo requerido. Un horario sin configurar puede exigir carga manual.

### Horas adicionales (`/liquidacion/horas-adicionales`)

Registrá horas adicionales indicando empleado, fecha, minutos o tramo horario y motivo. La pantalla aclara que la carga queda auditada y no tiene efecto en el sueldo hasta que una regla aprobada la use. Consultá [horas adicionales](pantallas.md#horas-adicionales).

### Conceptos y tasas (`/liquidacion/conceptos`)

Los perfiles autorizados gestionan conceptos, tasas, recargos, configuración de presentismo y los porcentajes de pago de feriados y días no laborables. Comprobá alcance, vigencia y valores antes de guardar. Los porcentajes y reglas deben validarse con el responsable contable antes del uso real.

### Feriados (`/liquidacion/feriados`)

Administrá el calendario de días especiales de la empresa: feriados nacionales y días no laborables (con la casilla «Se paga aunque no se trabaje», solo en el no laborable), la confirmación de los tramos efectivamente trabajados por empleado —también en un día no laborable—, la confirmación masiva de la jornada programada para una lista de empleados y la importación de los feriados del año con previsualización. Al generar la planilla, el pago se calcula según los porcentajes configurados en **Conceptos y tasas**. Las fechas se muestran y se cargan como DD/MM/YYYY. Consultá [feriados y pago de días especiales](pantallas.md#feriados-y-pago-de-días-especiales).

## Equipos

Los artículos, movimientos y entregas están separados del legajo personal. Admin y RRHH operan; otros usuarios pueden consultar dentro de su alcance si tienen permiso.

### Artículos (`/equipos/articulos`), alta (`/equipos/articulos/nuevo`) y edición (`/equipos/articulos/[id]/editar`)

Consultá el catálogo de artículos y equipos. Para agregar o modificar, abrí el formulario correspondiente, completá los datos y guardá. Revisá la identificación y variantes antes de operar stock.

### Nuevo equipo (`/equipos/articulos/equipos/nuevo`)

Usá este formulario para dar de alta un equipo con los datos solicitados. Guardá solo después de comprobar la identificación del bien.

### Depósitos (`/equipos/depositos`), alta (`/equipos/depositos/nueva`) y edición (`/equipos/depositos/[id]/editar`)

Consultá los depósitos y administrá sus datos desde las pantallas de alta o edición. Los movimientos de existencias se registran en Movimientos, no editando directamente el depósito.

### Movimientos (`/equipos/movimientos`) y nuevo movimiento (`/equipos/movimientos/nuevo`)

El listado es el libro de movimientos. Para un ingreso, ajuste o traslado permitido, elegí la acción de alta, completá artículo, cantidades, depósitos y demás datos solicitados. Verificá origen y destino antes de guardar.

### Entrega (`/personal/empleados/[id]/entregas/nueva`)

Desde el legajo, abrí la acción de entrega. Seleccioná los artículos o equipos, cantidades y demás datos; comprobá las existencias y guardá. Ejemplo: entregá un artículo de protección al empleado y verificá que aparezca en su historial.

### Devolución (`/personal/empleados/[id]/entregas/[lineaId]/devolucion`)

Desde la línea de entrega pendiente, abrí la devolución y completá los datos solicitados. Al guardar vuelve al legajo. Si ya no hay cantidad pendiente, la acción puede dejar de estar disponible.

### Renovaciones (`/equipos/renovaciones`)

Consultá las entregas próximas a renovar o vencidas. Abrí el legajo correspondiente para revisar el historial o elegí **Registrar renovación** para iniciar una entrega.

## Administración

### Empresa (`/administracion/empresa`)

El administrador configura los datos y parámetros de la empresa activa. Verificá los datos identificatorios y el efecto de cada parámetro antes de guardar.

### Unidades (`/administracion/unidades`), nueva (`/administracion/unidades/nueva`) y edición (`/administracion/unidades/[id]/editar`)

Consultá, creá y editá unidades de negocio. Al crear, elegí un código único y nombre; el código se conserva. Desactivar una unidad mantiene su historial y puede estar impedido si tiene empleados con asignación vigente.

### Usuarios (`/administracion/usuarios`), invitación (`/administracion/usuarios/nuevo`) y edición (`/administracion/usuarios/[id]/editar`)

Buscá usuarios y revisá su perfil y alcance en la empresa activa. Para invitar, completá correo, perfil y alcance solicitado; el destinatario debe aceptar el enlace. Para editar, abrí el usuario y guardá los cambios permitidos. Un jefe necesita al menos una unidad asignada. Activar o desactivar no borra el historial.

Si una persona olvidó su contraseña, un usuario autorizado puede generar un enlace de restablecimiento desde el listado y compartirlo de forma segura. El cambio de contraseña no reactiva una membresía.

El listado muestra si cada persona tiene el **doble factor** activo. Si lo perdió (por ejemplo, cambió de celular), un usuario autorizado puede elegir **Restablecer doble factor**: la persona deberá activar de nuevo su app, y sus dispositivos recordados y códigos de respaldo anteriores dejan de servir. La contraseña no cambia.

## Mi perfil y recibos

### Seguridad (`/miperfil/seguridad`)

Desde el menú de tu usuario elegí **Seguridad**. Ahí se administra tu doble factor, que es propio de tu cuenta y vale para todas tus empresas.

**Activar el doble factor:**

1. En **Doble factor**, elegí **Empezar la activación**.
2. La pantalla muestra un código QR y una clave para cargar a mano. Con tu app autenticadora (Google Authenticator, Microsoft Authenticator, Authy, 1Password, etc.) escaneá el QR o cargá la clave.
3. Ingresá el código de seis dígitos que muestra la app y elegí **Confirmar la activación**. Recién ahí el doble factor queda activo.
4. La pantalla muestra **diez códigos de respaldo, una sola vez**. Guardalos en un lugar seguro, fuera de este sistema (en papel o en un administrador de contraseñas). No vuelven a mostrarse: si los perdés, generá códigos nuevos desde esta misma pantalla.

**Ingresar con el doble factor:** después de la contraseña, ingresá el código de la app. Si marcás **Recordar este dispositivo por 30 días**, en los próximos 30 días este equipo no vuelve a pedirlo. Pasado ese plazo, o si revocás el dispositivo, se pide de nuevo.

**Usar un código de respaldo:** en la pantalla **Verificá tu acceso**, elegí **Usar un código de respaldo** e ingresá uno de los diez. Sirve una sola vez y verifica la sesión; después, andá a **Seguridad** y revisá tu app (si la perdiste, activala de nuevo) y generá códigos nuevos si hace falta.

**Regenerar y desactivar:** con el doble factor activo podés generar **códigos de respaldo nuevos** (los anteriores dejan de servir) o **desactivarlo** con confirmación; al desactivarlo, tus códigos de respaldo y dispositivos recordados se descartan y cada ingreso vuelve a pedir solo la contraseña.

**Dispositivos recordados:** la lista muestra cada equipo recordado con su nombre, cuándo se lo recordó, cuándo vence y su último uso. **Revocar** hace que ese dispositivo vuelva a pedir el código la próxima vez; la sesión ya abierta no se cierra al revocar.

**Si perdés el celular con la app:** no te preocupes por la contraseña: desde otro equipo recuperá la contraseña si hace falta (ver Recuperar contraseña, más arriba) e ingresá con un **código de respaldo**. Después, en **Seguridad**, activá de nuevo la app en el celular nuevo y generá códigos de respaldo nuevos. Si tampoco tenés códigos de respaldo, pedile a quien administra los usuarios de tu empresa —o al super admin— que restablezca tu doble factor desde el listado de usuarios; vas a tener que activarlo de nuevo, sin cambiar tu contraseña.

### Conexiones MCP (`/miperfil/conexiones-mcp`)

Una conexión MCP identifica a tu usuario en una sola empresa y acota qué puede hacer tu herramienta externa. La dirección del recurso se muestra en esta pantalla; el servidor debe tenerla configurada con la URL pública terminada en `/mcp`.

**Crear una clave personal:** en **Nueva conexión**, completá nombre e integración, elegí solo los permisos operativos que necesites y, si habilitás escritura, cargá también el vencimiento. La clave se muestra **una sola vez**: copiala a un gestor de contraseñas y confirmá que la guardaste. Si la perdés, rotá la conexión. Las conexiones de escritura con clave personal siempre vencen; las de solo lectura pueden configurarse sin vencimiento.

**OAuth:** cuando tu cliente se registra por OAuth, la pantalla de consentimiento (`/oauth/consent`) te pide aprobar el acceso. Antes de aprobar, RRHH crea o reautoriza la conexión con los permisos mínimos del piloto. La aprobación no amplía permisos ya concedidos de forma implícita: para eso hay que crear o rotar una credencial con el alcance correcto.

**Qué puede hacer:** según los permisos concedidos y vigentes de tu perfil, la herramienta puede consultar personal, horarios, horas, feriados, disciplina y vacaciones, y —solo si la conexión tiene escritura explícita— cargar o corregir datos acotados con clave de idempotencia. No devuelve importes de sueldo, archivos sensibles ni diagnósticos. La justificación por MCP solo funciona cuando el tipo de falta no exige certificado; en ese caso, adjuntá el certificado por la web.

**Confirmaciones de alto impacto:** la baja de un empleado, el registro o la anulación de una sanción y la confirmación de tramos trabajados en un feriado no se ejecutan directamente. La herramienta primero prepara la solicitud; en esta misma pantalla, RRHH o ADMIN la revisa y la aprueba o rechaza. Recién después la herramienta puede ejecutarla con los mismos datos. Las solicitudes vencen a los 30 minutos.

**Revocar y rotar:** revocar corta el acceso de inmediato y no se puede deshacer. Rotar genera un secreto nuevo y el anterior deja de funcionar. Cerrar sesión en la web no revoca una conexión MCP ya autorizada; para cortarla, revocála acá o borrá la autorización del cliente.

**Administración de la empresa:** si tu perfil es ADMIN, esta pantalla también lista las conexiones activas de la empresa para que puedas revocar las ajenas. No podés rotarlas ni consentirlas en nombre de su titular.

### Recibos (`/miperfil/recibos`)

Una persona con legajo vinculado puede consultar sus propios recibos disponibles. Abrí el recibo deseado para consultarlo o descargarlo cuando la acción esté disponible. Si falta uno, consultá a RRHH o Finanzas.

Los datos de contacto propios se administran desde las opciones de perfil disponibles en la interfaz. Si no ves tus datos, pedí que revisen la vinculación entre usuario y legajo.

## Plataforma

Estas pantallas son para super admin; no sustituyen la administración dentro de una empresa.

### Resumen (`/plataforma`)

Consultá estadísticas agregadas y accedé a la administración de empresas. La plataforma no muestra ni opera datos internos de personal de las empresas.

### Empresas (`/plataforma/empresas`) y nueva (`/plataforma/empresas/nueva`)

La dirección `/plataforma/empresas` lleva al resumen de plataforma, donde se listan empresas y estados. Para crear una, elegí la acción de alta, completá los datos de la empresa y de su primer administrador y seguí el proceso de invitación. Desde el listado, las opciones autorizadas permiten suspender o reactivar una empresa y gestionar invitaciones según su estado. Leé la confirmación antes de suspender.

### Usuarios (`/plataforma/usuarios`)

Listá los usuarios de todas las empresas y filtrá por empresa, nombre o correo, perfil y estado. Por membresía podés editar nombre, apellido, perfil y unidades, activar o desactivar el acceso a esa empresa, cancelar una invitación pendiente, generar un enlace de recuperación de contraseña para compartirlo con la persona (se muestra una sola vez) y, si la persona tiene el doble factor activo, restablecérselo con confirmación. La plataforma no muestra legajos ni sueldos. Tu propia seguridad la administrás en **Seguridad** (`/plataforma/seguridad`), igual que cualquier usuario en su Mi perfil.

## Preguntas frecuentes

**¿Por qué no veo un menú o un empleado?** Revisá la empresa activa; el perfil y alcance pueden limitar tanto los menús como los registros. Solicitá ayuda al administrador.

**¿Por qué no puedo guardar?** Comprobá los mensajes de los campos, las fechas, el estado del registro y los permisos. No repitas una operación de pago sin verificar antes si ya se confirmó.

**¿Las advertencias de cobertura bloquean vacaciones?** No por sí solas: informan para ayudar a tomar una decisión.

**¿Puedo modificar una planilla pagada?** No. Está cerrada y es inmutable; consultá a RRHH y Finanzas ante una diferencia.

**¿Dónde encuentro las definiciones?** En el [glosario](../../GLOSSARY.md); las reglas detalladas y permisos están en la [documentación de diseño](../README.md).

## Capturas de pantalla

Las capturas deben generarse únicamente sobre una instalación de demostración con datos ficticios. No publiques imágenes de personas, sueldos, correos o archivos reales. El procedimiento y las limitaciones de captura están en [`scripts/manual/README.md`](../../scripts/manual/README.md).

La galería completa, organizada por módulo con la ruta y el estado de cada imagen, está en [capturas.md](capturas.md).
