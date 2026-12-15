# Cobertura de pantallas

Este índice relaciona cada pantalla implementada con sus entradas, acciones y la sección del manual que las explica. Los campos y botones dependen de permisos y estado; «sin entradas» significa que la pantalla no tiene un formulario propio. Las rutas con parámetros se abren desde un registro existente.

La comprobación automática verifica que cada `page.tsx` tenga una fila con columnas completas y una referencia a una sección existente. **No verifica por sí sola** que los textos reflejen fielmente la interfaz ni descubre botones nuevos: hay que contrastarlos con los componentes y probar los recorridos cuando cambien.

La [bitácora de revisión](revision-controles.md) registra qué pantallas se contrastaron contra el código y cuáles siguen pendientes; la presencia de una fila aquí no implica que esté auditada. Las [capturas de cada pantalla](capturas.md) muestran la interfaz sobre una instalación de demostración con datos ficticios.

| Ruta | Entradas y valores | Acciones o resultado | Referencia |
|---|---|---|---|
| `/` | Período mensual y unidad disponible; empleado sin filtros | Ver resumen, enlaces de tarjetas y pendientes, desplegar evolución, autogestión | [Inicio](pantallas.md#navegación-inicio-e-indicadores) |
| `/indicadores` | Período, mes y filtros de unidad, categoría, forma, tipo y nivel | Aplicar, restablecer, cambiar bloque y exportar CSV | [Indicadores](pantallas.md#navegación-inicio-e-indicadores) |
| `/login` | Correo válido y contraseña | Entrar o abrir recuperación | [Acceso](pantallas.md#acceso) |
| `/auth/recuperar` | Correo válido | Enviar solicitud de recuperación | [Recuperación](pantallas.md#recuperación-invitación-y-selección-de-empresa) |
| `/auth/aceptar` | Contraseña de al menos 8 caracteres y enlace válido | Aceptar invitación o cambiar contraseña | [Invitación](pantallas.md#recuperación-invitación-y-selección-de-empresa) |
| `/empresas` | Sin campos editables; selección de membresía o invitación | Entrar, seguir acá, aceptar y entrar o rechazar | [Selección](pantallas.md#recuperación-invitación-y-selección-de-empresa) |
| `/sin-permiso` | Sin entradas | Explicación de acceso denegado y regreso | [Sin permiso](pantallas.md#recuperación-invitación-y-selección-de-empresa) |
| `/personal/empleados` | Nombre, legajo, DNI, unidad, categoría, estado, datos de pago | Filtrar, limpiar, nuevo, abrir, editar o baja | [Empleados](pantallas.md#empleados-alta-edición-y-legajo) |
| `/personal/empleados/nuevo` | Nombres, apellido, DNI, ingreso, asignaciones y datos opcionales | Crear legajo o crear y configurar horario | [Alta](pantallas.md#empleados-alta-edición-y-legajo) |
| `/personal/empleados/[id]` | Archivo PDF o imagen hasta 10 MB en Documentos | Cambiar pestaña, editar, cambiar asignación, baja, adjuntar, descargar y entregar | [Legajo](pantallas.md#empleados-alta-edición-y-legajo) |
| `/personal/empleados/[id]/editar` | Nombres, apellido, DNI y datos personales opcionales | Guardar cambios | [Edición](pantallas.md#empleados-alta-edición-y-legajo) |
| `/personal/empleados/[id]/baja` | Fecha de egreso y motivo obligatorios | Guardar baja o cancelar | [Baja](pantallas.md#baja-cambio-de-unidad-y-cambio-de-categoría) |
| `/personal/empleados/[id]/cambiar-unidad` | Unidad de destino, fecha y motivo opcional | Guardar cambio de unidad | [Unidad](pantallas.md#baja-cambio-de-unidad-y-cambio-de-categoría) |
| `/personal/empleados/[id]/cambiar-categoria` | Categoría de destino, fecha y motivo opcional | Guardar cambio de categoría | [Categoría](pantallas.md#baja-cambio-de-unidad-y-cambio-de-categoría) |
| `/personal/empleados/[id]/horario` | Fecha, ciclo de 1 a 26 semanas, tramos, reglas, excepciones y rango | Agregar o quitar, vista previa, guardar o cancelar | [Horario](pantallas.md#horario) |
| `/personal/empleados/[id]/entregas/nueva` | Fecha, constancia, observación y líneas de artículo, depósito, cantidad o equipo | Agregar o quitar línea, registrar entrega o cancelar | [Entrega](pantallas.md#entrega-y-devolución) |
| `/personal/empleados/[id]/entregas/[lineaId]/devolucion` | Fecha, cantidad hasta pendiente, estado, depósito y motivo | Registrar devolución | [Devolución](pantallas.md#entrega-y-devolución) |
| `/personal/categorias` | Búsqueda, modalidad y estado | Filtrar, limpiar, nueva, detalle y desactivar | [Categorías](pantallas.md#categorías-y-precios) |
| `/personal/categorias/nueva` | Código, nombre, modalidad, importe positivo y primer día de mes | Guardar o cancelar | [Nueva categoría](pantallas.md#categorías-y-precios) |
| `/personal/categorias/[id]` | Importe, primer día de mes y motivo opcional para nuevo precio | Consultar historial y guardar nueva vigencia | [Detalle](pantallas.md#categorías-y-precios) |
| `/personal/categorias/[id]/editar` | Nombre; importe y vigencia solo si precio no protegido | Guardar, cancelar o agregar nuevo precio | [Edición](pantallas.md#categorías-y-precios) |
| `/personal/categorias/[id]/horas-extra` | Criterio diario o mensual, umbral en minutos, divisor de horas solo en modalidad mensual, rige desde y motivo | Guardar o cancelar la nueva configuración de horas extra | [Horas extra de la categoría](pantallas.md#categorías-y-precios) |
| `/disciplina/faltas` | Mes, texto, tipo y estado | Filtrar, registrar, abrir detalle o borrar cuando habilitado | [Faltas](pantallas.md#faltas) |
| `/disciplina/faltas/nueva` | Empleado, tipo y fechas desde y hasta | Guardar o cancelar | [Registro](pantallas.md#faltas) |
| `/disciplina/faltas/[id]` | Motivo y certificado; motivo obligatorio al rechazar | Enviar, aprobar o rechazar justificación; borrar si procede | [Detalle](pantallas.md#faltas) |
| `/disciplina/sanciones` | Texto, nivel y estado | Filtrar, registrar, consultar o anular con motivo | [Sanciones](pantallas.md#sanciones-y-configuración) |
| `/disciplina/sanciones/nueva` | Empleado, nivel, fechas, motivo breve y descripción opcional | Guardar o cancelar | [Registro](pantallas.md#sanciones-y-configuración) |
| `/disciplina/configuracion` | Nombre y opciones de tipo; nivel, peso y vigencia | Editar, guardar o cancelar | [Configuración](pantallas.md#sanciones-y-configuración) |
| `/vacaciones/solicitudes` | Empleado, período con saldo, fechas y comentario opcional | Ver empleado, solicitar, aprobar, rechazar o cancelar | [Solicitudes](pantallas.md#solicitudes-y-calendario) |
| `/vacaciones/calendario` | Mes y unidad o todas | Ver mes, mes anterior o siguiente | [Calendario](pantallas.md#solicitudes-y-calendario) |
| `/vacaciones/configuracion` | Año, tramos de escala y datos de grupo de cobertura | Ver período, calcular saldos, editar escala o grupo | [Configuración](pantallas.md#saldos-escala-y-cobertura) |
| `/liquidacion/planillas` | Período mensual de 1900 a 9999 | Generar período y abrir detalle | [Planillas](pantallas.md#planillas) |
| `/liquidacion/planillas/[periodo]` | Ajuste, forma de pago, motivo de devolución, fecha de pago y decisión de presentismo | Generar, recalcular, editar borrador, enviar, devolver, exportar o pagar | [Detalle](pantallas.md#planillas) |
| `/liquidacion/horas` | Período 2000 a 2100, empleado, horas no negativas y motivo | Consultar propuesta —con horas normales y extra si la categoría tiene criterio— y guardar horas | [Horas](pantallas.md#horas-del-período) |
| `/liquidacion/horas-adicionales` | Empleado, fecha, minutos 1 a 1440 o tramo, motivo | Guardar carga y consultar cargas | [Horas adicionales](pantallas.md#horas-adicionales) |
| `/liquidacion/conceptos` | Filtros, concepto, tasas, vigencias, asignaciones, presentismo y porcentajes de días especiales (caso, porcentaje, vigente desde y motivo) | Filtrar, crear, abrir detalle, cargar vigencia, asignar, configurar presentismo o guardar porcentaje de pago | [Conceptos](pantallas.md#conceptos-tasas-y-presentismo) |
| `/liquidacion/feriados` | Rango de fechas, día (fecha, nombre, tipo y paga si no trabaja), confirmación por legajo, masiva (día, empleados y motivo) e importación (año y fechas elegidas) | Consultar, agregar, corregir o eliminar día, guardar confirmación, confirmar jornada programada, buscar e importar feriados | [Feriados](pantallas.md#feriados-y-pago-de-días-especiales) |
| `/equipos/articulos` | Búsqueda de equipo por código, serie, IMEI, patente o legajo | Nuevo artículo o equipo, editar, desactivar o baja | [Artículos](pantallas.md#artículos-y-equipos) |
| `/equipos/articulos/nuevo` | Código, nombre, unidad, seguimiento, renovación y variantes | Guardar artículo | [Alta artículo](pantallas.md#artículos-y-equipos) |
| `/equipos/articulos/[id]/editar` | Nombre, unidad, seguimiento, renovación y variantes; código fijo | Guardar cambios | [Editar artículo](pantallas.md#artículos-y-equipos) |
| `/equipos/articulos/equipos/nuevo` | Artículo identificado, depósito, código único y datos del equipo | Registrar equipo | [Nuevo equipo](pantallas.md#artículos-y-equipos) |
| `/equipos/depositos` | Artículo, depósito y variante para filtrar existencias | Nuevo depósito o movimiento, editar y desactivar | [Depósitos](pantallas.md#depósitos-y-movimientos) |
| `/equipos/depositos/nueva` | Código y nombre obligatorios | Crear depósito | [Alta depósito](pantallas.md#depósitos-y-movimientos) |
| `/equipos/depositos/[id]/editar` | Código y nombre del depósito | Guardar cambios | [Editar depósito](pantallas.md#depósitos-y-movimientos) |
| `/equipos/movimientos` | Sin filtros de entrada; libro de movimientos | Consultar o abrir nuevo movimiento | [Movimientos](pantallas.md#depósitos-y-movimientos) |
| `/equipos/movimientos/nuevo` | Tipo, fecha, artículo, variante, depósito, cantidad y motivo según tipo | Registrar movimiento | [Nuevo movimiento](pantallas.md#depósitos-y-movimientos) |
| `/equipos/renovaciones` | Sin filtros; listas de vencidas y próximas | Abrir legajo o registrar renovación | [Renovaciones](pantallas.md#entrega-y-devolución) |
| `/administracion/empresa` | Nombre, datos comerciales, CUIT y archivo de logo | Guardar, cancelar, subir, reemplazar o quitar logo | [Empresa](pantallas.md#empresa-y-unidades) |
| `/administracion/unidades` | Búsqueda por código o nombre y filtro de estado | Filtrar, crear, editar o desactivar | [Unidades](pantallas.md#empresa-y-unidades) |
| `/administracion/unidades/nueva` | Código único y nombre | Guardar o cancelar | [Nueva unidad](pantallas.md#empresa-y-unidades) |
| `/administracion/unidades/[id]/editar` | Nombre; código de solo lectura | Guardar o cancelar | [Editar unidad](pantallas.md#empresa-y-unidades) |
| `/administracion/usuarios` | Nombre o correo, perfil y estado | Filtrar, invitar, editar, activar, desactivar o restablecer contraseña | [Usuarios](pantallas.md#usuarios) |
| `/administracion/usuarios/nuevo` | Nombres, apellido, correo, perfil, unidades y legajo opcional | Guardar invitación o cancelar | [Invitación](pantallas.md#usuarios) |
| `/administracion/usuarios/[id]/editar` | Perfil y unidades para jefe | Guardar o cancelar | [Edición de usuario](pantallas.md#usuarios) |
| `/miperfil/recibos` | Sin entradas; recibos propios de planillas pagadas | Ver desglose y descargar PDF | [Recibos](pantallas.md#mis-recibos-y-perfil) |
| `/miperfil/conexiones-mcp` | Nombre, integración, permisos operativos, escritura opcional y vencimiento | Crear y copiar secreto una vez, rotar, revocar, aprobar o rechazar confirmaciones | [Conexiones MCP](pantallas.md#conexiones-mcp) |
| `/oauth/consent` | Sin entradas propias; se aprueba o rechaza la autorización mostrada | Aprobar acceso o rechazar | [Conexiones MCP](pantallas.md#conexiones-mcp) |
| `/plataforma` | Correo, nombres y apellido al invitar otro primer administrador | Nueva empresa, cancelar invitación, invitar, suspender o reactivar | [Plataforma](pantallas.md#super-admin-plataforma-y-empresas) |
| `/plataforma/empresas` | Sin entradas; redirige a Plataforma | Consultar resumen de empresas | [Plataforma](pantallas.md#super-admin-plataforma-y-empresas) |
| `/plataforma/empresas/nueva` | Nombre, CUIT opcional, datos comerciales y primer administrador | Crear empresa e invitar o cancelar | [Nueva empresa](pantallas.md#super-admin-plataforma-y-empresas) |
| `/plataforma/usuarios` | Empresa, nombre o correo, perfil y estado | Filtrar, editar, activar, desactivar, restablecer contraseña o cancelar invitación | [Usuarios de plataforma](pantallas.md#super-admin-usuarios-de-todas-las-empresas) |
| `/plataforma/usuarios/[empresa]/[id]/editar` | Nombre, apellido, perfil y unidades de la membresía | Guardar o cancelar | [Usuarios de plataforma](pantallas.md#super-admin-usuarios-de-todas-las-empresas) |
