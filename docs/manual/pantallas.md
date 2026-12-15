# Referencia de pantallas, datos y botones

[Volver al manual](README.md) · Consultá también la [guía de navegación](README.md#acceso-y-navegación).

Esta referencia describe las opciones implementadas. Las acciones pueden no aparecer por permisos, empresa, alcance, estado o falta de datos. Las opciones de listas dependen de la configuración de la empresa; elegí un valor ofrecido, no escribas un identificador. Las comprobaciones de la pantalla no reemplazan las validaciones al guardar: si aparece un error, leelo y corregí el dato indicado.

**Convenciones:** las fechas son `DD/MM/AAAA`, por ejemplo `05/04/2026`, y se escriben con máscara o se eligen del calendario en español; los meses y años se eligen como «Marzo 2027»; las horas se ingresan `HH:MM`. Un campo marcado opcional puede dejarse vacío. En ejemplos se usan datos ficticios. Los botones de guardar se deshabilitan o indican «Guardando…» mientras se procesa; esperá la confirmación antes de repetir. Un enlace **Cancelar** vuelve sin enviar el formulario.

## Acceso y empresa activa

### Acceso

| Dato o acción | Qué ingresar o qué hace |
|---|---|
| Correo | Dirección de correo del usuario, por ejemplo `ana@ejemplo.com`. |
| Contraseña | La contraseña de ese usuario; distingue lo que se ingresó. |
| **Entrar** | Verifica los datos e inicia la sesión; muestra un mensaje si no puede hacerlo. |
| **¿Olvidaste tu contraseña?** | Abre el formulario de recuperación. |

Ejemplo: ingresá `ana@ejemplo.com` en **Correo**, escribí la contraseña de ese usuario y elegí **Entrar**. Si la pantalla marca un campo, leelo y corregí el dato indicado; si la contraseña se perdió, usá **¿Olvidaste tu contraseña?** y seguí la recuperación.

### Recuperación, invitación y selección de empresa

- **Recuperación:** ingresá el correo y enviá la solicitud; la confirmación es genérica para proteger la privacidad. Abrí el enlace recibido. Si no llega, contactá a quien administra usuarios.
- **Aceptar invitación o cambiar contraseña:** el campo **Nueva contraseña** exige al menos **8 caracteres** y como máximo **72 bytes en UTF-8**; algunos caracteres ocupan más de un byte. **Aceptar invitación** o **Restablecer contraseña** verifica el enlace y guarda la contraseña para el usuario global. Si el enlace venció o no es válido, pedí uno nuevo. Restablecer la contraseña no reactiva accesos suspendidos ni acepta invitaciones pendientes de empresa.
- **Elegir empresa:** en una membresía activa usá **Entrar**, o **Seguir acá** si ya es la activa. En una invitación pendiente, **Aceptar y entrar** acepta la membresía y entra; **Rechazar** rechaza la invitación. Una empresa suspendida o membresía inactiva no habilita el trabajo. **Cambiar empresa** en el encabezado vuelve a la selección cuando corresponde.
- **Sin permiso:** informa que la operación no está habilitada; volvé al inicio y consultá al administrador.

En recuperación, el correo debe tener formato válido; la confirmación no indica si existe una cuenta ni garantiza que llegue un mensaje. **Volver al acceso** vuelve al inicio de sesión. En la selección de empresa se muestran invitaciones pendientes y membresías activas: **Aceptar y entrar** y **Entrar** están deshabilitados si la empresa está suspendida; **Rechazar** rechaza la invitación. Si no hay acceso ni invitaciones, pedí que te inviten con el correo mostrado. En **Sin permiso**, **Volver al inicio** abre el inicio; no cambia los permisos.

Ejemplo: para recuperar la contraseña, ingresá `ana@ejemplo.com`, elegí **Enviar enlace** y abrí el enlace recibido; completá **Nueva contraseña** con al menos 8 caracteres y elegí **Restablecer contraseña**. En la selección de empresa, **Tus empresas** muestra una tarjeta por membresía activa con el nombre de la empresa y tu perfil: en la tarjeta de `Comercial Andina`, donde ya trabajás, el botón dice **Seguir acá**, y en la de otra empresa elegí **Entrar** para cambiar. En **Invitaciones pendientes**, la tarjeta muestra la empresa, el perfil propuesto — «Te invitaron como jefe de unidad» — y una marca cuando la empresa está suspendida; elegí **Aceptar y entrar** para sumarte, o **Rechazar** para declinarla sin entrar. Si no hay acceso ni invitaciones, la pantalla muestra tu correo para pedir la invitación.

Ejemplo de **Sin permiso**: no tiene datos para cargar ni acciones sobre registros; muestra «Tu perfil no tiene acceso a esta sección. Si la necesitás para tu trabajo, pedile a quien administra los usuarios que te habilite el permiso» y el único botón, **Volver al inicio**, abre el inicio sin cambiar los permisos.

### Verificar el acceso (doble factor)

| Dato o acción | Qué ingresar o qué hace |
|---|---|
| Código de la app | Los seis dígitos que muestra tu app autenticadora. |
| Código de respaldo | Uno de los diez códigos guardados al activar el doble factor; sirve una sola vez. Se llega con **Usar un código de respaldo**. |
| Recordar este dispositivo por 30 días | Casilla opcional: durante 30 días este equipo no vuelve a pedir el código. |
| **Verificar** | Completa la sesión y entra al destino anterior al acceso. |
| **Cerrar sesión** | Cierra la sesión pendiente y vuelve al acceso. |

Ejemplo: después de **Entrar** con correo y contraseña, la pantalla **Verificá tu acceso** pide el código de la app; completá los seis dígitos, marcá **Recordar este dispositivo por 30 días** si es tu equipo habitual y elegí **Verificar**. Si no tenés la app, elegí **Usar un código de respaldo**, escribí uno de los diez códigos guardados y **Verificar**: al entrar, la guía te lleva a **Seguridad** para revisar la app.

## Navegación, inicio e indicadores

- **Menú lateral:** abre cada módulo visible para el perfil. En móvil se abre desde el menú. El nombre de la empresa indica el contexto activo.
- **Inicio (perfiles de gestión):** elegí **Período** (mes y año) y, salvo Jefe de unidad, **Unidad de negocio** o Todas; **Ver resumen** actualiza el tablero. Las tarjetas, según permisos, muestran empleados activos, costo laboral, ausentismo, faltas por revisar y estado de la planilla. **Costo laboral del período** y **Ausentismo** abren el bloque correspondiente de Indicadores; **Faltas por revisar** abre las faltas pendientes del mes; **Planilla del período** abre su detalle o el listado si no existe. La tarjeta de empleados activos muestra la cifra, pero no es un enlace.
- **Inicio: gráficos y pendientes.** **Activos, incorporaciones y bajas · 12 meses** despliega o cierra los valores mensuales del gráfico; Distribución por unidad y Masa salarial por unidad muestran sus datos sin formularios. Los enlaces de **Pendientes de acción** llevan a faltas por revisar, solicitudes de vacaciones, líneas bloqueadas del borrador, empleados con datos de pago incompletos o saldos sin calcular. **Próximos** muestra comienzos de vacaciones, cumpleaños y aniversarios. **Unidades de negocio**, si aparece, abre su administración.
- **Inicio del empleado:** **Mis vacaciones** muestra saldo y solicitudes recientes; **Solicitar vacaciones** abre el formulario. **Mis últimas faltas** ofrece **Justificar** solo para faltas sin justificar o rechazadas, con permiso. **Mis últimos recibos** muestra períodos y netos; **Mis recibos** abre el listado.
- **Indicadores:** en **Período** elegí Mes, Trimestre o Año y completá **Mes de referencia**. Podés seleccionar Unidad de negocio y, cuando se ofrecen, Categoría, Forma de pago, Nivel de sanción y Tipo de falta. **Aplicar filtros** actualiza los resultados; **Restablecer** vuelve a los filtros iniciales. Los botones **Sueldos**, **Disciplina** y **Vacaciones** cambian el bloque visible según permisos. **Exportar CSV** descarga el bloque cuando está habilitado. Las tarjetas comparan con el período anterior; los gráficos acompañan tablas de evolución y comparación. Si aparece un aviso de grupo demasiado chico, se ocultan importes para proteger la privacidad.
- **Listados:** escribí una búsqueda, elegí filtros y usá la acción de buscar o aplicar cuando exista; **Limpiar filtros** restablece la consulta. El enlace del registro o **Ver detalle** abre su información. **Nuevo**, **Editar**, **Desactivar** u otras acciones aparecen solo donde están disponibles; la desactivación puede pedir confirmación.
- **Buscador de empleado:** escribí parte del nombre, apellido o legajo y **elegí una coincidencia**. Escribir el texto sin seleccionar no equivale a elegir una persona; los resultados respetan permisos, alcance y propósito.

En el Inicio de gestión, **Período** es obligatorio y acepta un mes válido con año de cuatro dígitos entre 1000 y 9999; si no es válido se usa el mes actual. En el Inicio del empleado se muestran como máximo las tres solicitudes, faltas y recibos consultados más recientes; los enlaces abren las pantallas completas.

En Indicadores, **Mes de referencia** es obligatorio y usa el mismo rango de años. **Trimestre** agrupa por trimestre calendario: por ejemplo, mayo corresponde a abril–junio; **Año** abarca enero–diciembre del año elegido. Para quitar un filtro individual elegí **Todos**; **Restablecer** vuelve a la consulta inicial. Cambiar de bloque conserva los filtros aplicados. **Exportar CSV** aparece para Admin, RRHH o Finanzas con permiso del bloque activo y descarga sus datos filtrados, sin revelar importes protegidos; otros perfiles pueden ver indicadores autorizados sin poder exportarlos.

Ejemplo de inicio: elegí noviembre de 2026 en **Período**, dejá **Unidad de negocio** en Todas y elegí **Ver resumen**; si la tarjeta **Faltas por revisar** muestra una cantidad, abrí ese enlace para verlas. Ejemplo de indicadores: dejá **Período** en Mes, elegí noviembre de 2026 en **Mes de referencia**, elegí **Aplicar filtros**, cambiá al bloque **Disciplina** y, si el enlace aparece, **Exportar CSV**.

## Personal

### Empleados: alta, edición y legajo

En **Personal → Empleados**, buscá a la persona o abrí **Nuevo empleado**.

En el listado podés buscar por **Nombre, legajo o DNI**, filtrar por **Unidad de negocio**, **Categoría**, **Estado** (Activo o Con baja) y, con permiso de edición, **Datos de pago: Incompletos**. **Nuevo empleado** abre el alta; el nombre del empleado abre su legajo y **Editar**, cuando se ofrece, abre la edición.

| Campo del alta | Dato válido y uso |
|---|---|
| Nombres y Apellido | Texto obligatorio, no vacío. |
| DNI | Obligatorio, exactamente **8 dígitos**, sin puntos. |
| Fecha de ingreso | Fecha válida obligatoria. El mes no puede ser posterior al mes actual; una fecha posterior dentro del mismo mes sí pasa esta comprobación. |
| Unidad de negocio, Categoría, Forma de pago | Seleccioná una opción disponible en cada lista; son obligatorias al crear. |
| CUIT/CUIL | Opcional; si lo cargás, **11 dígitos**. |
| Fecha de nacimiento | Opcional; si se completa, fecha válida. |
| Calle, número, piso o departamento, localidad, provincia, código postal, teléfono | Opcionales; escribí los datos de contacto que correspondan. |
| Correo electrónico | Opcional; si se completa debe ser un correo válido. |
| Banco, CBU, alias bancario | Opcionales; el CBU, si se completa, tiene **22 dígitos**. |
| Observaciones | Texto opcional. |

**Crear legajo** registra el empleado y asignaciones iniciales. **Crear legajo y configurar horario** crea el legajo y continúa al horario. En edición, **Guardar cambios** actualiza los datos personales y opcionales; las asignaciones se cambian desde sus acciones específicas. En el legajo, **Adjuntar documento** recibe PDF, JPG, PNG o WEBP de hasta **10 MB** y requiere seleccionar archivo. Las acciones de documento y edición dependen del permiso.

Antes del alta debe haber una empresa disponible, al menos una unidad activa, una categoría activa y una forma de pago activa. Si falta alguna, la pantalla explica qué configurar en lugar de mostrar el formulario; **Ir a categorías** o **Administración → Empresa** abre la configuración indicada. DNI y CUIT/CUIL no deben estar repetidos en otro legajo. El sistema genera el número de legajo; no se ingresa en el formulario.

Al usar **Crear legajo**, esperá el mensaje de confirmación: aparece también el enlace **Configurar horario** para continuar después. Al usar **Crear legajo y configurar horario**, se abre directamente el horario del legajo nuevo. En **Editar datos del legajo**, **Volver al legajo** sale sin enviar y **configurar el horario** abre su pantalla; cambiar el horario requiere guardar allí. La edición no cambia fecha de ingreso, unidad, categoría ni forma de pago inicial mediante este formulario; **Guardar cambios** vuelve a la pestaña Datos.

El legajo tiene pestañas **Resumen**, **Datos**, **Historia**, **Documentos**, **Horario**, **Faltas**, **Sanciones** y **Entregas y equipos**, según permiso. **Editar datos** abre la edición; **Cambiar unidad de negocio**, **Cambiar categoría** y **Registrar baja** abren sus formularios. En Documentos, **Descargar** abre el archivo; en Entregas, **Registrar entrega** o **Registrar devolución** abren el formulario correspondiente. **Volver a empleados** regresa al listado.

Ejemplo: ingresá `Ana`, `Pérez`, el DNI ficticio `38210456` y una fecha de ingreso válida como `01/03/2026`; seleccioná unidad, categoría y forma de pago disponibles, y elegí **Crear legajo**. Después, en el listado, buscá `38210456`, abrí el legajo desde el nombre y usá **Editar datos** para completar el teléfono; **Guardar cambios** vuelve a la pestaña Datos y el teléfono guardado se ve en esa pestaña. Para los documentos, abrí la pestaña **Documentos**: sin archivos muestra «No hay documentos adjuntos»; en **Archivo del legajo** elegí un PDF, JPG, PNG o WEBP de hasta 10 MB — por ejemplo `dni-anaperez.pdf` — y elegí **Adjuntar documento**; el archivo queda en la lista como **Descargar** seguido de su nombre, y ese enlace lo abre.

### Baja, cambio de unidad y cambio de categoría

| Pantalla | Datos | Botón y efecto |
|---|---|---|
| Baja | **Fecha de egreso** válida y **Motivo de la baja**, ambos obligatorios. | **Guardar** registra la baja; las asignaciones vigentes terminan en la fecha de egreso y se conserva el historial. **Cancelar** vuelve sin guardar. |
| Cambiar unidad | **Unidad de destino**, **Vigente desde** obligatorios y **Motivo** opcional. | **Guardar cambio de unidad** registra la asignación; la anterior termina el día previo. |
| Cambiar categoría | **Categoría de destino**, **Vigente desde** obligatorios y **Motivo** opcional. | **Guardar cambio de categoría** registra la nueva vigencia y cierra la anterior el día previo. |

Para registrar una baja, la fecha de egreso debe ser **posterior** al ingreso y no puede quedar antes de una asignación ya programada; el legajo debe seguir activo. **Guardar** registra la baja directamente y vuelve a Historia; **Cancelar** o **Volver al legajo** sale sin guardarla. Si hay entregas pendientes de devolución, se muestran como aviso: no bloquean la baja y se pueden recibir después del egreso.

Para cualquiera de los dos cambios de asignación, elegí un destino activo; la fecha nueva debe ser posterior al inicio de la asignación abierta. Si no hay destinos activos disponibles, se muestra un aviso en vez del formulario. **Volver al legajo** sale sin enviar; al guardar, se abre la pestaña Historia.

Ejemplo: para la baja de Ana Pérez ingresá `30/11/2026` en **Fecha de egreso** — posterior a su ingreso y a toda asignación programada —, escribí `Renuncia` en **Motivo de la baja** y elegí **Guardar**; se abre la pestaña Historia. Para un cambio de categoría en otro legajo activo, elegí la categoría de destino `Administrativo` y **Vigente desde** `01/01/2027`, posterior al inicio de su asignación vigente, y elegí **Guardar cambio de categoría**. Para un cambio de unidad en otro legajo activo, elegí la unidad de destino `Comercial`, **Vigente desde** `01/11/2026` y, si corresponde, escribí `Traslado` en **Motivo (opcional)**; **Guardar cambio de unidad** cierra la asignación anterior el día previo, `31/10/2026`.

### Horario

En el legajo abrí el horario. **Vigente desde** es una fecha obligatoria; **Semanas del ciclo** admite de **1 a 26**; un ciclo de 1 se repite semanalmente. **Motivo** es opcional. Al reducir el ciclo se quitan de la edición las reglas de las semanas eliminadas.

En cada día usá **Agregar tramo** (`+`) para incorporar horas desde/hasta y **Quitar tramo** (`×`) para retirarlas. Un día sin tramos no tiene jornada; la pausa entre tramos no cuenta. Un tramo cuyo fin es anterior a su comienzo cruza medianoche.

El tramo que se agrega empieza como `09:00–17:00`: cambiá ambas horas si necesitás otra jornada. Ingreso y fin deben ser distintos; los controles trabajan con precisión de minutos. La nueva fecha de vigencia debe ser posterior al inicio del horario vigente.

**Agregar regla mensual** permite elegir día de semana, ocurrencia del **1.º al 5.º** y tramo; reemplaza la regla semanal en esa fecha. **Quitar regla** la retira. **Agregar excepción** agrega una fecha dentro de la vigencia; marcá **Sin jornada (feriado)** o indicá el tramo alternativo. **Quitar excepción** la retira. Para comprobar el resultado, ingresá un rango **Desde/Hasta** y elegí **Ver vista previa**: muestra jornada por fecha y total de minutos, sin guardar. **Guardar** crea la vigencia; **Cancelar** vuelve sin guardarla.

No repitas una regla mensual para el mismo día y ocurrencia ni dos excepciones para la misma fecha. Si la excepción no está marcada como **Sin jornada**, debe tener tramo. Al editar un horario existente se precargan sus reglas, pero hay que indicar una nueva fecha de inicio; guardar cierra el horario anterior el día previo. **Volver al legajo** sale del editor sin guardar.

Ejemplo: ingresá `01/01/2027` en **Vigente desde**, dejá **Semanas del ciclo** en `1` y cargá de lunes a viernes el tramo `09:00–17:00`; agregá una excepción marcada **Sin jornada (feriado)** para un feriado y, si querés, un **Motivo** como `Jornada bancaria`. Ingresá un rango **Desde/Hasta** y elegí **Ver vista previa** para revisar la jornada resultante; **Guardar** crea la vigencia y **Cancelar** vuelve al legajo sin guardarla.

### Categorías y precios

En el listado, la acción de alta abre **Nueva categoría**; el detalle muestra la información y las vigencias. Los controles de edición o desactivación dependen del permiso y estado.

Buscá por **código o nombre** y filtrá por **Modalidad** (Mensual o Por hora) y **Estado** (Activas o Inactivas). **Nueva categoría** abre el alta; el detalle permite consultar el historial. En el listado, **Desactivar** pide confirmación; en el detalle, **Desactivar categoría** envía directamente la operación. En ambos casos se conservan los registros y se rechaza si tiene empleados con asignación vigente.

| Campo | Valor |
|---|---|
| Código y Nombre | Obligatorios; el código identifica la categoría y no debe duplicarse. |
| Importe inicial en pesos | Obligatorio, mayor que cero y con hasta dos decimales; por ejemplo `150000,50`. |
| Vigente desde | Fecha válida que sea el **primer día del mes**. |
| Modalidad | Elegí **Mensual** o **Por hora**. |

**Guardar** crea la categoría y su primer precio; **Cancelar** vuelve al listado. Para un nuevo precio, completá **Importe en pesos**, **Inicio del nuevo precio** en el primer día del mes y, opcionalmente, **Motivo**; **Guardar** agrega la vigencia. Si hay aviso de retroactividad, las planillas pagadas no cambian. Un precio usado en una planilla cerrada no se modifica: agregá uno nuevo según indique la interfaz.

En cada tarjeta, **Ver historial** abre la categoría, **Editar** abre su formulario y **Desactivar** abre la confirmación **Sí, desactivar** cuando está activa. En el historial, el nuevo precio debe ser mayor que cero, con hasta dos decimales, y comenzar el primer día de un mes posterior al inicio del precio abierto; el precio anterior termina el día previo. El formulario de **Nuevo precio** aparece si existe un precio abierto. En el detalle también puede aparecer **Desactivar categoría**, que envía directamente la operación. **Volver a categorías** regresa al listado.

En **Editar categoría**, **Nombre** es obligatorio. Si el precio abierto no está protegido, también se pueden corregir el importe y la fecha de ese mismo precio; esa corrección no es una nueva vigencia. Si el precio ya fue usado en una planilla, esos campos quedan deshabilitados, pero podés cambiar el nombre y usar **Agregar nuevo precio**. Si no hay precio abierto, solo se edita el nombre.

Ejemplo: en **Nueva categoría** completá Código `ADM`, Nombre `Administrativo`, modalidad **Mensual**, Importe inicial `150000,50` y **Vigente desde** `01/01/2027`; **Guardar** muestra **Categoría creada**. Para un aumento, abrí su detalle y en **Nuevo precio** cargá `165000` con inicio `01/02/2027` — primer día de un mes posterior al precio abierto — y **Guardar**; el precio anterior termina el día previo. En el listado **Categorías**, escribí `ADM` en **Buscar por código o nombre** y elegí **Filtrar**: cada tarjeta muestra código, nombre, modalidad, precio vigente y estado — Activa o Inactiva —, con **Ver historial**, **Editar** y, si está activa, **Desactivar** → **Sí, desactivar**; deja de ofrecerse para nuevas asignaciones conservando su historial y se rechaza si tiene empleados con asignación vigente, y cancelar la confirmación la deja activa. Si el nombre se cargó con una errata, **Editar** abre **Editar categoría**: corregilo — el campo **Nombre** es obligatorio — y elegí **Guardar**, que muestra «Categoría guardada.»; **Cancelar** vuelve al historial. Si el precio abierto ya se usó en una planilla, **Importe en pesos** y **Vigente desde** aparecen deshabilitados con el aviso «Precio protegido: este importe ya se usó en una planilla y no se puede corregir»: guardá solo el nombre o usá **Agregar nuevo precio**, que abre el historial.

Desde el detalle de una categoría también se configuran las **horas extra** de esa categoría (**Nueva configuración de horas extra**): elegí un solo **Criterio** —**Diario** o **Mensual**—, el **Umbral en minutos** desde el que el excedente cuenta como hora extra (diario: hasta 1440; mensual: hasta 44640), **Rige desde** y, si querés, **Motivo**. Solo las categorías de modalidad **Mensual** cargan un **Divisor de horas** (entero mayor que cero, independiente del umbral: el valor hora se deriva dividiendo el básico por ese divisor); una categoría por hora no lleva divisor. **Guardar** registra la vigencia y la anterior queda en el historial, cerrada el día previo. Solo computa trabajo efectivo: las vacaciones, los feriados sin jornada y los días de falta no cuentan para el umbral.

Ejemplo: abrí el detalle de `Administrativo`, elegí **Diario** en **Criterio**, cargá `480` en **Umbral en minutos** (8 h por día), `01/01/2027` en **Rige desde** y **Guardar**: desde esa fecha, lo trabajado por encima de 8 h en el día es hora extra. Con **Criterio Mensual**, un umbral de `11520` equivale a 192 h en el período.

## Disciplina

### Faltas

En el listado buscá y filtrá; **Registrar falta** abre el formulario y **Ver detalle** muestra el caso. El formulario exige **Empleado** elegido en el buscador, **Tipo de falta** de las opciones disponibles, **Fecha desde** y **Fecha hasta** válidas y ordenadas. Para una ausencia de un día usá la misma fecha en ambos campos. **Guardar** registra; **Cancelar** vuelve al listado.

El listado permite elegir **Mes**, buscar por **empleado o tipo** y filtrar por **Tipo** y **Estado**; también muestra un calendario de las faltas filtradas. **Limpiar filtros** vuelve a la consulta inicial.

**Mes anterior** y **Mes siguiente** cambian el mes desde el calendario y reinician los demás filtros. El nombre de una ficha abre el detalle cuando el perfil puede consultarlo. En cada fila, **Borrar** abre una confirmación: **Sí, borrar** elimina la falta y sus certificados; cancelar conserva ambos. La operación no se permite si corresponde a un período con planilla pagada.

Ejemplo de listado: elegí abril de 2026 en **Mes** y **Filtrar**; el calendario y las fichas muestran las faltas de ese mes. En la fila de la falta de Ana Pérez, **Borrar** abre la confirmación «Borrar la falta de Ana Pérez», que avisa «Se borrarán la falta del 05/04/2026 al 05/04/2026 y sus certificados. Esta acción no se puede deshacer.»; **Sí, borrar** la elimina junto con sus certificados y cancelar la confirmación conserva ambos. Si el período ya tiene planilla pagada, la operación no se permite.

Al registrar, **Fecha desde** no puede ser futura; el intervalo debe estar dentro de las fechas laborales del empleado y no puede solaparse con otra falta: en ese caso aparece «Ya hay una falta que coincide con parte del período.». Al guardar correctamente aparece **Falta registrada** en el formulario; **Volver a faltas** y **Cancelar** regresan al listado sin enviar. Ejemplo: en **Empleado** escribí `Pérez` y elegí a Ana Pérez de los resultados — hay que seleccionar una persona de la lista, no alcanza con escribir el nombre —, en **Tipo de falta** elegí `Enfermedad` e ingresá `05/04/2026` en **Fecha desde** y en **Fecha hasta** para una falta de un día ya transcurrido.

En el detalle, la justificación pide **Motivo** y, según el tipo de falta, **Certificado** obligatorio u opcional. El archivo admitido es PDF, JPG, PNG o WEBP, hasta **10 MB**. **Enviar justificación** la deja pendiente de revisión. **Ver** o **Descargar** abre o descarga cada certificado. El revisor puede consultar la jornada programada y los minutos que descuentan, ingresar **Motivo**, obligatorio para rechazar, y elegir **Aprobar justificación** o **Rechazar justificación**. La acción de borrar una falta, si está disponible, requiere confirmación y está limitada por el cierre del período.

El formulario de justificación aparece cuando la falta está sin justificar o rechazada y el usuario puede presentarla: para un empleado, solo en su propia falta; para RRHH o Admin, en la falta de cualquier empleado de su empresa. El de revisión aparece cuando está pendiente de revisión y el usuario tiene acceso. En el detalle, **Borrar esta falta** despliega la confirmación: marcá la casilla y elegí **Borrar definitivamente**. Se eliminan también los certificados y se vuelve al listado. **Volver a faltas** regresa sin enviar. Una planilla pagada impide justificar, revisar o borrar la falta correspondiente.

Ejemplo de justificación: en el detalle de la falta sin justificar de Ana Pérez, escribí `Consulta médica` en **Motivo**, adjuntá el certificado si el tipo de falta lo exige y elegí **Enviar justificación**; queda pendiente de revisión. Con perfil RRHH o Admin podés cargar así la justificación de la falta de otro empleado de tu empresa: la falta queda igualmente pendiente de revisión. Quien revisa consulta la jornada programada y los minutos que descuentan, y elige **Aprobar justificación**, o escribe por qué la rechaza en **Motivo** y elige **Rechazar justificación**. Al guardar la revisión aparece el aviso «Revisión guardada.» y el formulario desaparece porque la falta ya no está pendiente.

### Sanciones y configuración

**Nueva sanción** pide empleado seleccionado, **Nivel de sanción**, **Fecha del hecho**, **Fecha de aplicación** y **Motivo breve**; la **Descripción** es opcional. **Guardar** registra; **Cancelar** vuelve al listado. La acción **Anular**, para quien tenga permiso, solicita un motivo y deja historial.

En el listado buscá por **empleado, motivo o nivel**; los filtros son **Nivel** y **Estado** (Vigentes, Vencidas o Anuladas). **Registrar sanción** abre el formulario; la acción de anulación solo aparece si está autorizada.

La **Fecha del hecho** no puede ser posterior a la **Fecha de aplicación**, y esta última no puede ser futura; las fechas deben estar dentro del período laboral del empleado. El motivo breve no puede estar vacío. El vencimiento se calcula según el nivel elegido. **Guardar** muestra la confirmación en el formulario; **Cancelar** o **Volver a sanciones** vuelve al listado sin enviar. Ejemplo: en **Empleado** escribí `Pérez` y elegí a Ana Pérez de los resultados; en **Nivel de sanción** elegí `Leve`, ingresá `03/04/2026` en **Fecha del hecho** y `05/04/2026` en **Fecha de aplicación** — ya ocurrida y no anterior al hecho —, escribí `Llegadas tardías reiteradas` en **Motivo breve** y, si hace falta el detalle completo, usá **Descripción (opcional)**; **Guardar** muestra «Sanción registrada.»

Para RRHH con permiso de anulación, **Anular** abre una confirmación en cada sanción no anulada. Ingresá un **Motivo de la anulación** no vacío y elegí **Anular definitivamente**; la sanción queda marcada como anulada y conserva su historial. Cerrar o cancelar la confirmación no la anula.

Ejemplo de anulación: en el listado, la fila de una sanción vigente muestra **Anular**; el diálogo «Anular la sanción de Ana Pérez» avisa que la sanción quedará marcada como anulada y conservará su motivo, y que la anulación es definitiva. Escribí `Corresponde a otra persona` en **Motivo de la anulación** y elegí **Anular definitivamente**; cancelar el diálogo la deja sin cambios. Para consultar las anuladas, filtrá por **Estado** Anuladas.

En **Configuración de disciplina**, **Editar** abre la configuración de un tipo o nivel; **Guardar** aplica y **Cancelar** descarta la edición. Un tipo tiene **Nombre**, **Activo**, **Descuenta sueldo si la falta no está justificada** y **Exige certificado al justificar**. Un nivel tiene **Nombre**, **Activo**, **Peso de riesgo** y **Vigencia en meses**; ambos números son enteros de **1 a 32767**.

El nombre no puede quedar vacío y el código mostrado no se edita. Tras guardar, el editor se cierra y muestra **Cambios guardados**; si falla, muestra el error y conserva los datos ingresados. Los cambios de descuento y certificado se aplican a faltas nuevas: las ya registradas conservan sus condiciones.

Ejemplo de configuración: elegí **Editar** en un nivel de sanción, ajustá el nombre si hace falta, escribí `2` en **Peso de riesgo** y `6` en **Vigencia en meses**, y elegí **Guardar**; el editor se cierra y aparece **Cambios guardados**.

## Vacaciones

### Solicitudes y calendario

Quien opera sobre otra persona usa el buscador y **Ver empleado**. Sin elegir a nadie, la pantalla invita a elegir un empleado para ver sus saldos y solicitudes; el aviso «No se encontraron los saldos de ese empleado.» aparece recién después de elegir a alguien sin saldos. Para solicitar, seleccioná un **Período** disponible con saldo, fechas **Desde** y **Hasta**, y opcionalmente un **Comentario**. El fin debe ser igual o posterior al inicio; se cuentan días corridos, incluidos ambos extremos, y no pueden superar el saldo. Ejemplo: del `01/03/2027` al `03/03/2027` son **3 días**. **Solicitar vacaciones** envía la solicitud; permanece deshabilitado si las fechas no forman un intervalo válido o el saldo no alcanza.

El período debe tener saldo calculado y estar disponible: sus días se pueden pedir desde el 1.º de enero del año siguiente. Si el empleado ya tiene vacaciones aprobadas que se solapan, el sistema puede impedir la aprobación. Si no aparece ningún período disponible, consultá a RRHH.

La cobertura se consulta al elegir fechas. Un aviso no bloquea por sí mismo el envío ni la aprobación. En revisión, usá las pestañas **Pendientes**, **Aprobadas** e **Historial**. **Aprobar** abre una confirmación; **Aprobar solicitud** confirma y descuenta los días del saldo. **Rechazar** abre una confirmación con **Motivo del rechazo** obligatorio; si lo dejás vacío, el diálogo muestra «Ingresá el motivo del rechazo.»; **Rechazar solicitud** confirma y los días no se descuentan. La cancelación depende de estado, fecha y permiso.

En la lista propia, **Cancelar** abre el diálogo y **Cancelar solicitud** confirma; si estaba aprobada, los días vuelven al saldo. Cerrá el diálogo sin confirmar para conservar la solicitud.

En el calendario elegí **Mes** y **Unidad de negocio** (o Todas), y pulsá **Ver mes**. Las flechas **Mes anterior** y **Mes siguiente** cambian el mes conservando la unidad. Las aprobadas se muestran en verde y las solicitadas en amarillo.

En escritorio, cada fila corresponde a una persona y cada columna a un día; la fila **Ausentes** muestra el total diario. En móvil se presenta la lista de períodos y, cuando hay ausencias, **Ausentes por día** despliega sus cantidades.

Ejemplo de revisión: en la pestaña **Pendientes**, elegí **Aprobar** en la solicitud de Ana Pérez y confirmá con **Aprobar solicitud**; los días se descuentan del saldo. Para rechazarla, completá el **Motivo del rechazo** y confirmá con **Rechazar solicitud**; los días no se descuentan. Ejemplo de calendario: elegí marzo de 2027 en **Mes**, dejá **Unidad de negocio** en Todas y elegí **Ver mes**; con **Mes siguiente** pasás a abril conservando la unidad.

### Saldos, escala y cobertura

En **Configuración**, las pestañas son **Saldos del período**, **Escala de antigüedad** y **Cobertura de vacaciones**:

| Pestaña o control | Valores y funcionamiento |
|---|---|
| **Saldos del período → Período** | Elegí un año de la lista. **Ver período** cambia la consulta; no calcula saldos. El servidor admite años de 1900 a 32767. |
| **Calcular saldos del período** | Calcula o actualiza para quienes trabajaron en el año elegido. No modifica saldos con solicitudes aprobadas. Si la escala no cubre a todos, corregila antes de reintentar. |
| Tabla de saldos | Muestra empleado, antigüedad, días que corresponden, trabajados, usados, pendientes y progreso. Es de consulta: sus celdas no son editables. |
| **Escala de antigüedad → Hasta (años)** | Tope entero **inclusive**; el primer tramo empieza en 0 y cada siguiente empieza en el tope anterior más 1. El tope ingresado debe ser al menos un año mayor que el inicio del tramo y como máximo 32766; el último tramo es **Sin tope**. |
| **Días corridos** | Entero de **1 a 32767** para cada tramo, incluso el último sin tope. |
| **Agregar tramo** | Inserta un tramo con tope antes del tramo sin tope; completá su límite y días. Si faltan topes válidos o no queda espacio, no agrega. |
| **Quitar** | Elimina ese tramo con tope y el siguiente cubre su rango. El tramo final sin tope no muestra esta acción. |
| **Descartar cambios** | Devuelve el formulario a la última escala guardada; no cambia la base. Está deshabilitado si no hay cambios. |
| **Guardar escala** | Valida todos los tramos y registra la escala completa; si hay error señala el campo correspondiente. |

Ejemplo de escala: primer tramo de 0 a 5 años con 14 días; agregá otro tramo hasta 10 años con 21 días; el último queda de 11 años en adelante, con los días que defina la organización. Los valores son ilustrativos, no reemplazan el convenio aplicable.

Ejemplo de saldos: en **Saldos del período** elegí `2026`, elegí **Ver período** y luego **Calcular saldos del período**; esperá el aviso «Saldos calculados para 2026» antes de revisar la tabla, que queda como consulta.

En **Cobertura de vacaciones**:

| Campo o acción | Valores y funcionamiento |
|---|---|
| **Nombre del grupo** | Obligatorio, hasta **60 caracteres**; no puede duplicar otro grupo. |
| **Cobertura mínima** | Entero obligatorio de **1 a 99**, cantidad de integrantes que deberían tener jornada ese día. |
| **Integrantes** | Marcá manualmente al menos **una persona** en las casillas. Las categorías no agregan integrantes automáticamente. |
| **Crear grupo** | Guarda el grupo nuevo y activo. |
| **Editar** | En un grupo activo, carga nombre, mínimo e integrantes existentes en el formulario. |
| **Guardar cambios** | Guarda el grupo que se está editando. Si encuentra conflictos con vacaciones ya aprobadas en el año siguiente, los informa sin cambiar esas solicitudes. |
| **Desactivar** → **Desactivar grupo** | Abre y confirma la desactivación. El grupo deja de generar advertencias y conserva sus datos e historial. Cancelar la confirmación no lo desactiva. |

Ejemplo: seleccioná tres integrantes y un mínimo de 2; la pantalla advierte si, en las fechas consultadas, la cobertura disponible cae por debajo de 2. La advertencia no bloquea.

## Liquidación

### Planillas

En el listado elegí **Período** (mes y año entre enero de 1900 y diciembre de 9999) y pulsá **Generar período** para crear el borrador. El nombre del período abre el detalle. Allí **Generar período** crea el borrador si aún no existe y **Recalcular**, cuando está habilitado, actualiza su cálculo. Revisá cada línea y sus advertencias. Una línea bloqueada o una decisión de presentismo pendiente puede impedir el envío.

En cada fila, **Ver desglose** abre o cierra alertas, remuneración bruta, descuentos, contribuciones, ajustes, costo y conceptos —incluidos los detalles de horas extra y de pago de días especiales (adicional por feriado o día no laborable trabajado y los casos no trabajados, con horas, valor hora y porcentaje)—. Las alertas pueden indicar, entre otras cosas, categoría o precio faltantes, horas sin cargar, falta de CUIT/CUIL, ausencia de CBU o alias, faltas pendientes o neto negativo. El resumen superior muestra cuántas líneas están bloqueadas, con advertencia o con presentismo pendiente.

En un borrador editable, al abrir **Ver desglose** de una línea aparece el bloque «Agregar ajuste» (un título, no un botón), que solicita **Descripción** no vacía e **Importe** distinto de cero con hasta dos decimales; un importe negativo descuenta. Ejemplos: `1500,50` suma; `-200,00` descuenta. **Guardar ajuste** registra el cambio y recalcula la línea. **Cambiar forma de pago** exige elegir una de las disponibles; **Guardar forma de pago** aplica el cambio a la línea. Para presentismo, el **Motivo** es opcional: **Aplicar presentismo** suma la propuesta, **Descartar presentismo** la descarta y **Revertir presentismo** vuelve a dejar pendiente una decisión previa. Cuando la propuesta pendiente reduce el premio, tiene faltas pendientes de revisión o volvió a pendiente tras un recálculo, la fila muestra **Revisar presentismo** en rojo sin abrir el desglose: allí podés aplicar la reducción o rechazarla y pagar el premio completo, con lo que el desglose muestra el premio completo, las faltas computadas por estado y el importe sugerido. Mientras quede una revisión sin resolver, **Enviar a Finanzas** no procede. Si cambia la propuesta después de una decisión, puede volver a pendiente y mostrar el aviso correspondiente.

**Enviar a Finanzas** cambia el estado si se cumplen las condiciones. Enviada, **Devolver** solicita motivo y devuelve a borrador; **Exportar a Excel** descarga la planilla; **Confirmar pago** pide confirmación y la deja pagada e inmutable. Una planilla pagada puede exportarse, pero no editarse.

Para pagar, **Confirmar pago** abre un diálogo con **Fecha de pago** obligatoria. **Confirmar cierre** registra el pago y cierra definitivamente la planilla; **Cancelar** cierra el diálogo sin pagar. La devolución usa el campo **Motivo de devolución** obligatorio y el botón **Devolver a borrador**.

Ejemplo completo: en el listado elegí noviembre de 2026 y **Generar período**; en el detalle, abrí **Ver desglose** en las líneas con advertencia y resolvé lo bloqueante. Elegí **Agregar ajuste**, escribí `Premio` en **Descripción** y `1500,50` en **Importe**, y guardá con **Guardar ajuste**. Cuando el resumen ya no muestra líneas bloqueadas ni presentismo pendiente, **Enviar a Finanzas**; el botón indica la cantidad que falta si aún hay. Con la planilla enviada, Finanzas puede **Devolver** con el motivo (**Devolver a borrador**) o **Confirmar pago**: en el diálogo ingresá `04/12/2026` en **Fecha de pago** y elegí **Confirmar cierre**; desde ahí queda inmutable y puede **Exportar a Excel**.

### Horas del período

Elegí **Período** (mes y año entre 2000 y 2100) y seleccioná un **Empleado**. La propuesta distingue horas programadas, pagables y adicionales; es una estimación y **no acredita asistencia real**. En una fecha del calendario (feriado nacional o día no laborable) las pagables son solo los tramos confirmados de esa fecha —o 0 si nadie confirmó trabajo— y el motivo por fecha lo explica («FERIADO: se paga aparte», «DÍA NO LABORABLE sin trabajo confirmado», «Confirmación de feriado no visible» cuando tu perfil no puede ver las confirmaciones): la jornada prevista de ese día no se paga por la propuesta, porque en la planilla va por el rubro de días especiales. Revisá el detalle diario y los avisos. Si la categoría tiene criterio de horas extra configurado, el detalle distingue además las horas normales de las **extra** —por fecha y por recargo, desde que se cruza el umbral— y solo computa el trabajo efectivo; con criterio diario y sin trabajo detallado por día, lo indica en vez de clasificar el total mensual. Para guardar, ingresá **Horas a confirmar o corregir** como número no negativo con hasta dos decimales (por ejemplo `160.5`) y **Motivo obligatorio**: `0` significa cero confirmado, no pendiente. **Guardar horas** registra la cifra con auditoría; una planilla pagada congela horas y desglose. Sin horario, la carga es manual.

Ejemplo: elegí noviembre de 2026 en **Período** y seleccioná el empleado en el buscador; con la propuesta visible, ingresá `152` en **Horas a confirmar o corregir**, escribí `Confirmación de noviembre` en **Motivo** y elegí **Guardar horas**. Si la cifra propuesta coincide, ingresá la misma; si corregís, el motivo lo deja registrado.

### Horas adicionales

Elegí empleado y fecha. Al elegir el empleado se consultan las cargas existentes de su legajo. En **Modo**, seleccioná:

| Modo | Dato válido |
|---|---|
| Minutos | Entero entre **1 y 1440**; por ejemplo `90` equivale a una hora y media. |
| Tramo | **Desde** y **Hasta** en `HH:MM`; no pueden ser iguales. Si el fin es anterior al inicio, cruza medianoche. El sistema rechaza tramos que se solapen con otra carga de la misma fecha. |

Ingresá **Motivo**, obligatorio, y elegí **Guardar carga**. Al seleccionar empleado se muestran sus cargas; quedan auditadas, sin efecto en el sueldo hasta que una regla aprobada las use.

Ejemplo: seleccioná el empleado en la lista, elegí `04/12/2026` en **Fecha**, dejá **Modo** en Minutos y escribí `90`; completá **Motivo** con `Tareas de inventario` y elegí **Guardar carga**. La carga aparece en el listado que se consulta al elegir el legajo.

### Conceptos, tasas y presentismo

Al crear un concepto completá **Código único** (hasta 40 caracteres), **Nombre** (hasta 60), **Tipo** (bonificación, descuento, aporte o contribución), **Alcance** (por empleado o categoría) y **Orden de aplicación** (entero de 0 a 999). En primera vigencia elegí **Etapa** (bruto o neto), **Base** (bruto sin faltas, bruto con faltas o salario básico), **Forma** (porcentaje de 0 a 100 o monto fijo), **Valor** y **Rige desde** (mes). El porcentaje admite hasta tres decimales y el monto fijo hasta dos, por ejemplo `10,5` o `5025,25`.

**Crear concepto** lo crea pero aún no lo asigna; usá las opciones de asignación a empleado o categoría. Los aportes y contribuciones conservan su cálculo sobre la parte en relación de dependencia; etapa, base y forma no cambian ese cálculo. En una tasa existente ingresá **Tasa (%)** y **Vigente desde** (mes), y elegí **Cargar tasa**. Una vigencia retroactiva no cambia planillas pagadas.

Ejemplo de alta: completá **Código único** `BONO-PUNTUALIDAD`, **Nombre** `Premio por puntualidad`, **Tipo** Bonificación, **Alcance** Por categoría y **Orden de aplicación** `10`; en la primera vigencia elegí Etapa **Bruto**, Base **Bruto sin faltas**, Forma **Monto fijo**, **Valor** `5000,00` y **Rige desde** enero de 2027. **Crear concepto** lo deja disponible para asignar desde su detalle.

En el listado, **Buscar** acepta código o nombre; **Tipo**, **Etapa** y **Estado** filtran por las opciones visibles. **Aplicar filtros** ejecuta la búsqueda; **Nuevo concepto** abre el formulario y **Ver detalle** abre el concepto de la fila. **Volver al listado** regresa sin agregar datos.

En el detalle de una bonificación o descuento:

1. **Vigencias** muestra valores actuales e históricos. Para incorporar una nueva, elegí **Etapa** (Bruto/Neto), **Base** (Bruto sin faltas, Bruto con faltas o Salario básico), **Forma** (Porcentaje o Monto fijo), **Valor** y **Rige desde (mes)**. **Nueva tasa** registra la vigencia y cierra la anterior el día previo; un aviso informa si es retroactiva.
2. En **Asignaciones**, **Asignar por** ofrece Empleado o Categoría. Seleccioná el empleado o la categoría correspondiente, completá **Rige desde** y, opcionalmente, **Rige hasta**; la fecha final debe ser válida y no anterior a la inicial. Revisá que la asignación corresponda al alcance y objetivo que necesitás. **Asignar concepto** registra la asignación; el listado muestra su intervalo. Sin asignación vigente, el concepto no se aplica.
3. Ejemplo: creá una bonificación con alcance por categoría y vigencia desde marzo; en su detalle elegí **Categoría**, seleccioná una categoría disponible, cargá `01/03/2027` como inicio, dejá vacío el fin y pulsá **Asignar concepto**.

En los detalles de aportes y contribuciones se muestra **Nueva tasa**, con **Tasa (%)**, **Vigente desde** (mes) y **Cargar tasa**; el porcentaje debe estar entre 0 y 100, con hasta tres decimales. No aparece el formulario de asignación de bonificaciones y descuentos.

**Recargos de horas:** la pantalla **Horas trabajadas** puede mostrar tipo de recargo, horas e importe propuesto. Aunque existe lógica interna para configurarlos, en las pantallas actuales no se encontró un formulario ni botón de configuración de recargos; no se pueden configurar desde **Conceptos y tasas** mediante esta interfaz. Consultá al administrador antes de depender de esa configuración.

**Valor vigente:** el listado y los detalles muestran la tasa como porcentaje: por ejemplo, `11 %` para una tasa del 11 % (con dos decimales si los tiene, como `11,75 %`). Al cargar una tasa se ingresa el porcentaje, por ejemplo `11` para 11 %.

Para presentismo elegí **Categoría**, **Rige desde** (mes), **Forma** (monto fijo o porcentaje), **Base** (salario básico o bruto sin faltas) y **Valor**. El monto fijo debe ser mayor que cero y tener hasta dos decimales; el porcentaje debe estar entre 0 y 100 con hasta tres decimales. En una vigencia nueva también elegís **Ante faltas injustificadas**: **Pérdida total** o **Prorrateo**, y si prorrateás, **Prorrateo por** días u horas (por horas también restan las tardanzas y salidas anticipadas confirmadas). **Ejemplo con una base de ($)** modifica únicamente la simulación visible, no guarda esa base como configuración. **Guardar configuración** registra la vigencia; RRHH debe aplicar o descartar cada propuesta en el borrador. Con este criterio nuevo, la falta justificada no reduce el premio y la pendiente no resta sola: genera la revisión **Revisar presentismo** en la fila de la planilla. Las configuraciones guardadas antes conservan su criterio anterior hasta que guardes una vigencia nueva. Revisá las reglas y tasas con el responsable contable.

Ejemplo de presentismo: elegí la categoría `Administrativo`, **Rige desde** enero de 2027, **Forma** Porcentaje, **Base** Salario básico y **Valor** `8,5`; cambiá **Ejemplo con una base de ($)** si querés otra referencia para la simulación y elegí **Guardar configuración**. En el borrador de cada período, RRHH decide con **Aplicar presentismo** o **Descartar presentismo**.

### Feriados y pago de días especiales

En **Liquidación → Feriados y no laborables** (`/liquidacion/feriados`; también enlazada desde **Horas trabajadas**) cargá cada día especial con fecha (DD/MM/YYYY), nombre y tipo: **Feriado nacional** o **Día no laborable**. Una fecha no puede cargarse dos veces en la misma empresa. La casilla **Se paga aunque no se trabaje** solo está habilitada en un día no laborable —en el listado se muestra como «Se paga si no trabaja»—: si el empleado no lo trabaja, la modalidad horaria cobra las horas programadas de ese día (como si las hubiera trabajado, sin la excepción de feriado de su horario); sin la marca no cobra. En un feriado nacional la casilla está deshabilitada. **Corregir** cambia nombre, tipo y marca, pero no la fecha; **Eliminar** pide confirmación y queda bloqueado si el día ya tiene confirmaciones.

Para acreditar trabajo en un día especial —feriado nacional o día no laborable— confirmá los tramos efectivamente trabajados del empleado, con motivo obligatorio: el horario previsto no acredita trabajo por sí solo. **Confirmo que no trabajó este día** deshabilita los tramos y significa que no trabajó, distinto de **Sin confirmar** (todavía no hay ninguna confirmación). Al generar la planilla, el pago se calcula según los porcentajes configurados para cada caso.

**Confirmación masiva:** elegí un **Día especial** y marcá los empleados —**Seleccionar todos** marca a todos—; escribí el **Motivo de la confirmación** (obligatorio) y, si querés pisar confirmaciones previas, marcá **Reemplazar confirmaciones existentes**. **Confirmar jornada programada** confirma la jornada programada de cada empleado sin la excepción del día, en una sola operación. El resultado muestra cuántos quedaron **Confirmados**, cuántos fueron **Salteados sin jornada programada** y cuántos **Salteados por ya confirmados**; sin esa marca de reemplazo, quien ya confirmó no se pisa. El botón se deshabilita hasta elegir día y al menos un empleado. Ejemplo: para el `24/12/2026`, seleccioná a dos empleados, escribí `Jornada programada` y elegí **Confirmar jornada programada**.

**Importar feriados del año:** la fuente es comunitaria (**argentinadatos.com**): conviene revisar los feriados trasladables y los puentes antes de importar, porque pueden no coincidir con lo que defina cada convenio o la empresa. Elegí el **Año** (el actual o el siguiente) y pulsá **Buscar feriados**: la previsualización muestra cada día con fecha DD/MM/YYYY, nombre y tipo; los que ya están cargados aparecen deshabilitados como **«Ya cargado»** y los nuevos vienen seleccionados por defecto, junto con los avisos de la fuente (por ejemplo, un día ignorado por tipo no reconocido). Desmarcá lo que no quieras y elegí **Importar seleccionados**; solo entran los elegidos que no están cargados y el resultado informa cuántos entraron. Si la fuente no responde, la pantalla muestra «No se pudo consultar la fuente de feriados; podés cargarlos manualmente.» y no guarda nada.

Al generar la planilla, el pago de cada día especial entra como detalle separado por caso —feriado trabajado, feriado no trabajado, día no laborable trabajado o día no laborable pago no trabajado— con sus horas, valor hora y porcentaje, y queda congelado en la línea: se ve en el desglose de la línea y en la hoja **«Días especiales»** del Excel. Si trabajó, paga solo el adicional (la base ya está en el sueldo o la carga) y esos minutos no cobran además recargo de horas extra; si no trabajó, cobra solo la modalidad horaria con las horas programadas. Una categoría mensual sin divisor de horas muestra la advertencia correspondiente en vez de calcular ese adicional.

**Porcentajes de pago de días especiales:** en **Conceptos y tasas**, la sección **Porcentajes de pago de feriados y días no laborables** (con el permiso de conceptos) muestra una fila por caso —**Feriado trabajado (adicional)**, **Feriado no trabajado (modalidad horaria)**, **Día no laborable trabajado (adicional)** y **Día no laborable no trabajado con pago**— con su porcentaje vigente, el «vigente desde» en DD/MM/YYYY y el historial. Para una nueva vigencia elegí el caso, cargá el **Porcentaje (%)** entre 0 y 200, con hasta tres decimales (por ejemplo `100` o `12,5`), el **Vigente desde** como DD/MM/AAAA y el **Motivo**, y elegí **Guardar porcentaje**; la vigencia anterior queda en el historial. La pantalla advierte: «Los valores iniciales (art. 166 y 167 LCT) deben ser validados por el contador» antes del primer cierre; el contador y el convenio aplicable deben validarlos.

## Equipos, depósitos y movimientos

### Artículos y equipos

En **Artículos y equipos**, **Nuevo artículo** abre el alta y **Nuevo equipo** abre el registro identificado. La búsqueda de equipos acepta código, serie, IMEI, patente o legajo. La acción de edición modifica un artículo existente; las bajas o desactivaciones disponibles piden confirmación. Los campos del artículo son:

La búsqueda **Buscar equipo** filtra la lista de equipos identificados, no la grilla completa de artículos. Cada artículo muestra código, medida, seguimiento, devolución, renovación y variantes. **Modificar** abre su formulario; **Borrar** → **Sí, borrar** lo desactiva para nuevas entregas, pero conserva las anteriores. En los formularios, **Volver a artículos y equipos** regresa al listado sin enviar cambios.

| Campo | Valores |
|---|---|
| Código interno | Obligatorio; de solo lectura al editar. |
| Nombre | Obligatorio. |
| Unidad de medida | **Unidades** o **Pares (calzado)**. |
| Seguimiento | **Por cantidad** o **Por unidad identificada**. |
| Renovación cada | Vacío para sin plazo, o meses enteros de **1 a 120**. |
| Variantes | Opcionales, separadas por coma, por ejemplo `M, L, XL` o `41, 42`. |
| Requiere devolución | Casilla que indica si se espera devolución. |

**Guardar artículo** crea; **Guardar cambios** actualiza sin cambiar las entregas anteriores. Para **Nuevo equipo**, elegí un artículo con seguimiento por unidad y un depósito, e ingresá **Código interno único**. Marca, modelo, serie, IMEI, patente y chasis son campos adicionales. **Registrar equipo** lo deja disponible en el depósito seleccionado.

Ejemplo: en **Nuevo artículo** completá Código interno `EPP-001`, Nombre `Guantes de trabajo`, **Unidad de medida** Unidades, **Seguimiento** Por cantidad, **Renovación cada** `12` y marcá **Requiere devolución**; guardá con **Guardar artículo**. Para un equipo identificado, en **Nuevo equipo** elegí un artículo con seguimiento **Por unidad identificada** y un depósito, ingresá `TEL-0007` como **Código interno único** y, si corresponde, completá Marca y Serie; registrá con **Registrar equipo**. En la grilla del listado, la fila de `Guantes de trabajo` muestra Unidades, Por cantidad, Requiere, Cada 12 meses y sus variantes; **Modificar** abre **Modificar artículo**, donde el **Código interno** aparece de solo lectura: corregí el **Nombre** o las **Variantes** y elegí **Guardar cambios**, que confirma con «Artículo guardado: El catálogo quedó actualizado sin tocar entregas anteriores». Para retirar un artículo del alta de entregas, **Borrar** → **Sí, borrar**; cancelar la confirmación lo deja activo. La búsqueda **Buscar equipo** con `TEL-0007` filtra la lista de equipos identificados — acepta código, serie, IMEI, patente o legajo —, no la grilla de artículos.

En la lista de equipos, el estado puede indicar disponible, asignado, no apto o baja. **Dar de baja** → **Sí, dar de baja** aparece para unidades disponibles o no aptas y conserva su historial. Si está asignada, primero debe registrarse su devolución. Un código interno ya utilizado se rechaza.

### Depósitos y movimientos

Para un depósito, **Código** y **Nombre** son obligatorios. **Crear depósito** lo incorpora; en edición **Guardar cambios** actualiza sus datos. En el listado **Nuevo depósito** abre el alta y **Nuevo movimiento** abre la carga de stock. Las existencias pueden filtrarse por artículo, depósito y talle o número. Las opciones de modificación y desactivación dependen del permiso.

En la grilla de depósitos, **Modificar** abre el formulario con código y nombre editables; cambiar estos datos no altera movimientos ni existencias. **Borrar** → **Sí, borrar** desactiva el depósito para nuevas operaciones y conserva su historial. **Volver a depósitos** regresa sin enviar el formulario. Los filtros de existencias afectan el detalle mostrado; para consultar el saldo total quitá los filtros.

En **Movimientos**, el libro muestra fecha, tipo, artículo, depósito, cantidad y motivo; no permite editar ni borrar movimientos. Para corregir un saldo se registra un ajuste nuevo con motivo. Abrí **Nuevo movimiento** y elegí **Tipo**:

- **Ingreso de stock:** fecha, artículo por cantidad, talle o número si tiene variantes, depósito y cantidad entera positiva.
- **Ajuste:** los mismos datos, cantidad entera positiva o negativa distinta de cero y **Motivo obligatorio**.
- **Traslado entre depósitos:** origen y destino distintos, fecha, artículo, variante si corresponde y cantidad entera positiva.

**Registrar movimiento** guarda y actualiza existencias. Comprobá el saldo y que el origen y destino sean correctos antes de guardar. Los equipos identificados se registran como equipos, no mediante el selector de artículos por cantidad.

La fecha se inicia con la fecha actual; el motivo es opcional en ingreso y traslado. Si el artículo tiene variantes, **Talle o número** es obligatorio. Un ajuste negativo o traslado no puede dejar sin stock suficiente la combinación de artículo, variante y depósito. **Volver a movimientos** sale del formulario sin registrarlo. En un traslado, el registro procesa la salida y la entrada en una sola operación.

El libro de movimientos es de consulta: cada fila muestra fecha, tipo, artículo, depósito, cantidad con su signo — `+10` para un ingreso, `-2` para un ajuste — y motivo, con `-` si no tiene. No se editan ni se borran filas: si el saldo de `Guantes de trabajo` quedó en 8 por dos unidades dañadas, la corrección es el ajuste nuevo de `-2` con su motivo, que queda registrado en el libro.

Ejemplo: en **Nuevo depósito** cargá Código `DEP-01` y Nombre `Depósito central` y elegí **Crear depósito**. Después, en **Nuevo movimiento** con **Tipo** Ingreso de stock, dejá la **Fecha** propuesta, elegí el artículo `Guantes de trabajo` y el depósito `DEP-01`, escribí `10` en **Cantidad** y elegí **Registrar movimiento**. Para corregir un saldo, registrá un **Ajuste** con `-2` en cantidad y **Motivo** — por ejemplo `Unidades dañadas` —, que es obligatorio en este tipo. En el listado de depósitos, la fila de `Depósito central` muestra su código, el total de existencias y el estado Activo; **Modificar** abre **Modificar depósito**, donde corregí **Código** y **Nombre** y elegí **Guardar cambios**, que confirma con «Depósito guardado: Quedó disponible para cargar stock» sin alterar existencias ni movimientos. **Borrar** → **Sí, borrar** deja el depósito sin nuevas operaciones conservando su historial; cancelar la confirmación lo deja activo. Para consultar saldos, escribí `Guantes` en **Buscar artículo** y elegí **Filtrar**, o filtrá por **Depósito** y **Talle o número**; **Limpiar filtros** vuelve a los totales sin filtros.

### Entrega y devolución

Desde un legajo, **Nueva entrega** muestra fecha, constancia opcional elegida entre documentos del legajo y observación opcional. Cada línea pide **Artículo**, **Depósito** y, si corresponde, **Talle o número**. Para seguimiento por cantidad, ingresá una cantidad entera de al menos **1**; para una unidad identificada, elegí un **Equipo disponible**. La pantalla muestra saldo y si requiere devolución.

En **Tipo de entrega** elegí **Inicial**, **Renovación programada** o **Reemplazo anticipado**. El reemplazo anticipado exige **Motivo del reemplazo**; la casilla **Reiniciar plazo** determina si se toma la fecha nueva o se conserva la renovación anterior. **Agregar línea** añade otro artículo; **Quitar línea** elimina una línea de la edición; **Registrar entrega** guarda y actualiza existencias; **Cancelar** vuelve sin guardar.

La entrega admite de **1 a 50 líneas**; una unidad identificada representa una unidad por línea. La fecha no puede ser anterior al ingreso ni posterior al egreso del empleado. La constancia, si se selecciona, debe pertenecer a ese legajo. Se valida el saldo y la disponibilidad del equipo al guardar: si falla una línea, no se guarda ninguna. El formulario muestra la próxima renovación calculada cuando el artículo tiene plazo. **Volver a entregas y equipos** regresa al legajo sin enviar.

Para devolver una línea pendiente, completá **Fecha**, **Cantidad** entera entre **1 y el pendiente**, **Estado** (Apta, Dañada o Pérdida o robo), **Depósito de recepción** cuando corresponda y **Motivo**. **Registrar devolución** guarda la operación y actualiza el pendiente. Las condiciones de estado y depósito se validan al guardar. En **Renovaciones**, las listas **Vencidas** y **Próximas a vencer** muestran empleado, artículo, última entrega y próxima renovación. El nombre abre el legajo; **Registrar renovación** abre una nueva entrega. Una renovación pendiente no reserva stock.

La fecha de devolución debe ser igual o posterior a la entrega. Para **Apta** es obligatorio elegir un depósito activo: la cantidad vuelve a existencias o el equipo queda disponible. **Dañada** deja un equipo identificado como no apto; **Pérdida o robo** lo da de baja. En estos dos casos no se devuelve cantidad al stock disponible. El motivo es opcional y el depósito puede quedar sin seleccionar; si se selecciona, debe estar activo. Tras **Registrar devolución** se vuelve a la pestaña Entregas y equipos; **Volver a entregas y equipos** sale sin guardar.

Ejemplo de renovaciones: en **Vencidas**, la fila de Ana Pérez muestra `Guantes de trabajo` con la última entrega y la próxima renovación; su nombre abre el legajo en la pestaña Entregas y equipos, y **Registrar renovación** abre una entrega nueva. Si no hay nada pendiente, la lista muestra «No hay registros en esta lista»; en **Próximas a vencer** se consultan igual las que aún no llegaron a su plazo. Una renovación pendiente no reserva stock: se carga como entrega cuando ocurre.

Ejemplo: en el legajo de Ana Pérez, **Nueva entrega** con la fecha propuesta; en la línea elegí el artículo `Guantes de trabajo` y el depósito `DEP-01`, dejá **Cantidad** `1` y **Tipo de entrega** **Inicial**, y elegí **Registrar entrega**. Para devolver, abrí la línea pendiente, dejá **Cantidad** `1`, **Estado** **Apta**, elegí el **Depósito de recepción** y elegí **Registrar devolución**.

## Administración y plataforma

### Empresa y unidades

En **Empresa**, **Nombre** es obligatorio; **Nombre de fantasía**, **Razón social** y **CUIT** son opcionales. Si se ingresa CUIT, son **11 dígitos sin guiones**. **Guardar** registra los datos y **Cancelar** sale sin enviarlos. En el panel del logo seleccioná un PNG, JPG o WEBP de hasta **2 MB** y pulsá **Subir** o **Reemplazar**. **Quitar logo** pide confirmación y borra el archivo del almacenamiento.

En **Unidades**, el alta requiere **Código** único y **Nombre**. **Guardar** crea; **Cancelar** vuelve. El código no se puede cambiar después del alta. En edición se modifica el nombre; **Desactivar** conserva el historial y puede rechazarse si hay empleados con asignación vigente.

Ejemplo: en **Empresa** completá **Nombre** `Comercial Andina` y **CUIT** `30712345678`, y elegí **Guardar**; los demás datos y el logo son opcionales. En **Unidades**, abrí el alta, cargá Código `COM` y Nombre `Comercial`, y elegí **Guardar**; el código queda fijo y la unidad aparece en los listados de asignación. En el listado **Unidades**, buscá `COM` en **Buscar por código o nombre** y elegí **Filtrar**: la fila muestra código, nombre y estado Activa, con **Editar** y **Desactivar**. Para retirarla de nuevas asignaciones, **Desactivar** → **Sí, desactivar** conserva su código y su historial y se rechaza si hay empleados con asignación vigente; cancelar la confirmación la deja activa. En **Editar unidad de negocio** el código se conserva: corregí el **Nombre** — por ejemplo, `Comercial y depósitos` — y elegí **Guardar**; **Cancelar** vuelve al listado.

### Usuarios

El listado permite buscar por **nombre o correo** y filtrar por **Perfil** y **Estado** (Activos o Inactivos). **Invitar usuario** abre el formulario. Para invitar, completá **Nombres**, **Apellido** y **Correo del destinatario** obligatorios, elegí un **Perfil** permitido y, opcionalmente, un **Legajo** sin usuario. Para **Jefe de unidad**, marcá al menos una unidad. La casilla **Enviar la invitación por correo** solicita el envío; sin ella, cuando se genera un enlace, copialo y compartilo de forma segura. Si la persona ya tiene cuenta, la invitación puede quedar pendiente para aceptarla al entrar.

**Guardar** crea o invita según corresponda; **Cancelar** vuelve. En edición, cambiá perfil y alcance permitidos y guardá. **Activar/Desactivar** modifica el acceso sin borrar historial y puede pedir confirmación. **Restablecer contraseña**, cuando se ofrece, genera un enlace para compartir de forma segura; no reactiva membresías. La columna **Doble factor** muestra «Activo» o «Sin activar»; cuando está activo, **Restablecer doble factor** pide confirmación y quita el factor de la persona (deberá activarlo de nuevo), sin cambiar su contraseña.

En el listado, **Editar** perfil y alcance y **Activar/Desactivar** están disponibles para Admin; en una prueba en la demo, la fila de una invitación pendiente mostró **Desactivar** y **Restablecer contraseña**, por lo que no se debe asumir que estén ocultas. RRHH puede invitar con los perfiles que le permite el sistema y generar enlaces de recuperación. En el diálogo **Restablecer contraseña**, **Sí, generar enlace** produce un enlace de un solo uso, visible una sola vez; copialo antes de **Cerrar** y compartilo solo con su destinatario. **Cancelar** cierra el diálogo sin generarlo. Si un correo de invitación supera el límite de envío, esperá o desmarcá el envío por correo para generar un enlace, según indique el mensaje.

Ejemplo: en **Invitar usuario** completá Nombres `Ana`, Apellido `Pérez` y **Correo del destinatario** `ana@ejemplo.com`; elegí un perfil permitido — por ejemplo **Recursos Humanos** —, marcá **Enviar la invitación por correo** y elegí **Guardar**. Para invitar a un **Jefe de unidad**, marcá primero al menos una unidad en la lista. Si dejaste el envío sin marcar, copiá el enlace mostrado y compartilo de forma segura. En el listado, buscá `ana@ejemplo.com` en **Buscar por nombre o correo** y elegí **Filtrar**: la fila muestra perfil, alcance, estado y último acceso, con **Editar**, **Activar/Desactivar** y **Restablecer contraseña**. Para cortar el acceso sin borrar el historial, **Desactivar** → **Sí, desactivar**: la persona pierde el acceso aunque tenga una sesión abierta; cancelar la confirmación no cambia nada. Si olvidó su contraseña, **Restablecer contraseña** abre «Restablecer la contraseña de Ana Pérez» y **Sí, generar enlace** muestra el enlace una sola vez: copialo y compartilo solo con ella antes de **Cerrar**; **Cancelar** no genera nada. En **Editar usuario**, para cambiar el perfil elegí **Jefe de unidad** en **Perfil** y marcá al menos una unidad en «Unidades de negocio (al menos una)»; **Guardar** aplica el cambio y **Cancelar** vuelve al listado. El estado se cambia desde el listado, no desde la edición.

### Super admin: plataforma y empresas

En **Plataforma** las tarjetas muestran Empresas, Empresas activas, Membresías activas y Legajos cargados. La tabla muestra empresa, estado, usuarios activos, legajos, último acceso y situación del primer administrador: **Administrador listo**, **Invitación pendiente** o **Sin administrador**. Son datos agregados, no los legajos. La dirección de Empresas redirige a ese resumen.

**Nueva empresa** abre el alta: ingresá **Nombre** obligatorio; nombre de fantasía y razón social son opcionales; el **CUIT** opcional tiene 11 dígitos. Del primer administrador se requieren **Correo**, **Nombres** y **Apellido**. **Crear empresa e invitar** crea la empresa con catálogos iniciales y genera la invitación; **Cancelar** vuelve a plataforma sin enviar. Si el correo ya corresponde a un usuario, puede recibir una invitación para sumarse al entrar.

En cada fila, **Suspender** abre la confirmación **Sí, suspender**: impide entrar sin borrar datos. **Reactivar** abre **Sí, reactivar**: restablece el acceso según perfil y alcance. Si el primer administrador está pendiente, **Cancelar invitación** cancela esa invitación. Mientras no haya administrador listo, ingresá **Correo del administrador**, **Nombres** y **Apellido** obligatorios y pulsá **Invitar administrador** para invitar a otra persona. La plataforma no permite operar los legajos de las empresas.

El correo del primer administrador debe tener formato válido y los nombres y apellido no pueden quedar vacíos. **Crear empresa e invitar** vuelve al resumen cuando termina; si los datos son inválidos muestra un error. **Cancelar invitación** se ejecuta directamente, sin diálogo de confirmación; en cambio, suspender o reactivar exige confirmar en el diálogo. Cancelar ese diálogo conserva el estado actual.

Ejemplo: en **Nueva empresa** completá **Nombre** `Textil Sur` y, para el primer administrador, **Correo** `maria@ejemplo.com`, **Nombres** `María` y **Apellido** `González`; elegí **Crear empresa e invitar** y volvés al resumen con la invitación generada. Para cortar el acceso a una empresa, **Suspender** → **Sí, suspender**; para restablecerlo, **Reactivar** → **Sí, reactivar**. Si una empresa quedó sin administrador activo, en su fila completá **Correo del administrador**, **Nombres** y **Apellido** y elegí **Invitar administrador**. Si la invitación del primer administrador sigue pendiente, **Cancelar invitación** la cancela directamente, sin diálogo de confirmación. La dirección `/plataforma/empresas` no tiene pantalla propia: al abrirla, el sistema redirige a este mismo resumen.

### Super admin: usuarios de todas las empresas

En **Usuarios de plataforma** (`/plataforma/usuarios`) se listan los usuarios por empresa: empresa, usuario y correo, perfil, unidades, estado, doble factor («Activo» o «Sin activar») y último acceso. Filtrá por **Empresa**, por nombre o correo, por **Perfil** y por **Estado**; si nada coincide, limpiá los filtros. Cada fila es una membresía: **Editar** abre la pantalla de esa membresía con nombre, apellido, perfil y unidades de esa empresa (**Guardar** y **Cancelar**); el correo no se cambia. **Activar** o **Desactivar** pide confirmación y afecta solo a esa empresa. **Restablecer contraseña** genera un enlace de un solo uso, visible una sola vez, para compartirlo solo con la persona: en el diálogo, **Sí, generar enlace** lo muestra y **Cerrar** lo descarta; la contraseña nueva sirve para todas sus empresas, pero no activa accesos desactivados. Si la fila está pendiente, **Cancelar invitación** la cancela. La plataforma sigue sin ver legajos ni sueldos.

Ejemplo: elegí una empresa en el filtro **Empresa**, buscá a la persona por su correo y pulsá **Filtrar**. Para cortarle el acceso solo en esa empresa, **Desactivar** → **Sí, desactivar**. Si no recuerda su contraseña, **Restablecer contraseña** → **Sí, generar enlace**: copiá el enlace antes de **Cerrar** y pasáselo por un canal seguro.

### Mis recibos y perfil

En **Mis recibos** aparecen período, fecha de pago y neto de cada línea pagada. **Ver desglose** abre o cierra remuneración bruta, descuento por faltas, aportes, ajustes, neto en relación de dependencia, monotributo y conceptos; dentro del desglose, **Descargar recibo en PDF** descarga el comprobante. No se ingresan importes ni se modifica la planilla desde esta pantalla. Si no hay recibos pagados se muestra un aviso; sin legajo vinculado o permiso de lectura aparece **Sin permiso**. Consultá a RRHH si necesitás acceso. El menú de usuario ofrece las acciones de sesión y perfil disponibles.

Ejemplo: abrí **Mis recibos**; si no tenés líneas pagadas, la pantalla muestra «No tenés recibos de planillas pagadas». En la fila del período `11/2026`, pagada el `04/12/2026`, abrí **Ver desglose**: se despliegan Remuneración bruta, Descuento por faltas, Aportes, Ajustes, Neto en relación de dependencia y Monotributo, con el detalle de conceptos cuando hay. Dentro del desglose, **Descargar recibo en PDF** baja el comprobante; en esta pantalla no se cargan datos ni se envían formularios.

### Seguridad (Mi perfil y plataforma)

En **Seguridad** (`/miperfil/seguridad`; el super admin, `/plataforma/seguridad`) se administra el doble factor propio:

- **Empezar la activación**: muestra el QR y la **Clave para cargar a mano** para tu app autenticadora. Ingresá el **Código de la app** de seis dígitos y **Confirmar la activación**: recién ahí el doble factor queda activo.
- **Códigos de respaldo**: al activar y al elegir **Generar códigos nuevos** se muestran diez códigos, una sola vez. Guardalos fuera del sistema; cada uno sirve una sola vez. Los nuevos reemplazan a los anteriores.
- **Desactivar el doble factor**: pide confirmación; la cuenta vuelve a pedir solo la contraseña y se descartan códigos y dispositivos recordados.
- **Dispositivos recordados**: lista nombre, fecha en que se recordó, vencimiento y último uso de cada equipo recordado por 30 días. **Revocar** (con confirmación) hace que ese equipo vuelva a pedir el código; la sesión ya abierta no se cierra.

Ejemplo: elegí **Empezar la activación**, escaneá el QR con tu app, escribí el código que muestra y **Confirmar la activación**; copiá los diez códigos de respaldo en un lugar seguro y elegí **Ya los guardé**. Si cambiás de celular, ingresá con un código de respaldo desde otro equipo, activá de nuevo la app acá y generá códigos nuevos. Sin códigos de respaldo, pedile a quien administra tu empresa que restablezca tu doble factor desde el listado de usuarios.

### Conexiones MCP

En **Conexiones MCP** (`/miperfil/conexiones-mcp`) se muestran la dirección pública del recurso y tus conexiones activas. Para crear una clave personal completá **Nombre de la conexión**, **Integración**, marcá solo los **Permisos concedidos** necesarios y, si habilitás **Habilitar escritura**, cargá una **fecha de vencimiento**. El secreto se muestra una sola vez después de crear o rotar: copialo, guardalo en tu gestor de contraseñas y elegí **Ya lo guardé**. Si no aparece como opción, tu perfil no tiene permisos operativos para conceder en la empresa activa.

Cada conexión lista tipo, modo solo lectura o con escritura, permisos, vencimiento, creación y último uso. **Rotar clave** pide confirmación y reemplaza el secreto; el anterior deja de funcionar. **Revocar** pide confirmación y corta el acceso de inmediato.

Si tu perfil es ADMIN, la sección **Conexiones de la empresa** lista las conexiones activas de otras personas de la misma empresa y permite revocarlas; no permite rotarlas ni aprobarlas en su nombre. Si tu perfil es RRHH o ADMIN, **Confirmaciones solicitadas por MCP** muestra el resumen de cada baja, sanción o confirmación de feriado preparada por una herramienta, con solicitante y vencimiento. **Aprobar** habilita la ejecución con esos mismos datos; **Rechazar** la impide. Las solicitudes vencen a los 30 minutos.

Ejemplo: creá una conexión de solo lectura con `feriados:administrar`, copiá el secreto y pegalo en tu cliente MCP junto con la dirección mostrada. Para una baja preparada por MCP, abrí esta pantalla, revisá empleado, fecha y motivo, y elegí **Aprobar** solo si coinciden con lo hablado con RRHH.
