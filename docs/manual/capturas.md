# Capturas de pantalla

> **Datos ficticios.** Todas las capturas provienen de una instalación local de demostración (empresa «RRHH Demo S.A.») con personas, sueldos, correos `*.rrhh.local` y archivos inventados. Ninguna imagen representa personas, empresas ni datos reales. Las capturas autenticadas se tomaron por perfil: lo que ve cada usuario puede diferir según su perfil, permisos, alcance y el estado de los registros.

Esta galería complementa el [manual](README.md), que explica los recorridos; la [referencia de pantallas](pantallas.md), con cada campo y botón; y el [índice de cobertura](cobertura.md). El procedimiento de captura y sus limitaciones están descriptos en [`scripts/manual/README.md`](../../scripts/manual/README.md).

Las rutas con `[id]`, `[lineaId]` o `[periodo]` se abren desde un registro existente; los identificadores concretos de los ejemplos pertenecen a la demo y no se escriben a mano. Como la página reúne todas las imágenes, en una conexión lenta puede tardar en cargar.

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
11. [Redirecciones y estados especiales](#redirecciones-y-estados-especiales)
12. [Pendientes de captura](#pendientes-de-captura)

## Acceso y navegación

![Acceso con correo y contraseña](img/acceso.png)

`/login` · `img/acceso.png` — Pantalla de acceso: correo y contraseña, con enlace a la recuperación.

![Solicitud de restablecimiento de contraseña](img/recuperar.png)

`/auth/recuperar` · `img/recuperar.png` — Solicitud de restablecimiento; la confirmación no revela si el correo está registrado.

![Aceptar invitación con nueva contraseña](img/auth-aceptar.png)

`/auth/aceptar` · `img/auth-aceptar.png` — Formulario para aceptar una invitación o establecer una contraseña nueva desde un enlace de un solo uso. Requiere el enlace recibido; el enlace no aparece en la imagen.

![Selector de empresa](img/empresas-elegir.png)

`/empresas` · `img/empresas-elegir.png` — Selector «¿Con qué empresa trabajás?» para quien tiene membresías en más de una empresa. En la demo cada usuario tiene una sola empresa; con varias, la lista muestra todas.

![Pantalla de acceso denegado](img/sin-permiso.png)

`/sin-permiso` · `img/sin-permiso.png` — Estado de acceso denegado: el perfil no tiene habilitada la operación solicitada. Ofrece volver al inicio y sugiere pedir la habilitación a quien administra usuarios.

## Inicio e indicadores

![Inicio con resumen del día](img/inicio.png)

`/` · `img/inicio.png` — Punto de partida: saludo, indicadores del día, distribución por unidad y pendientes de acción. En la demo el período corriente no tiene planilla pagada y el costo laboral muestra «—»: es el comportamiento esperado, no un error.

![Indicadores, vista general](img/indicadores.png)

`/indicadores` · `img/indicadores.png` — Análisis de personal y liquidación por período y bloque, con filtros de unidad, categoría y forma de pago según el perfil.

![Indicadores, bloque sueldos de octubre](img/indicadores-sueldos-octubre.png)

`/indicadores` · `img/indicadores-sueldos-octubre.png` — Bloque Sueldos del mes 10/2026, con planilla pagada: importes en los KPIs, nota de grupo chico por unidad y tablas de evolución y comparación.

![Indicadores, bloque disciplina de octubre](img/indicadores-disciplina-octubre.png)

`/indicadores` · `img/indicadores-disciplina-octubre.png` — Bloque Disciplina del mismo mes: faltas del período y sanciones vigentes.

![Indicadores, bloque vacaciones de octubre](img/indicadores-vacaciones-octubre.png)

`/indicadores` · `img/indicadores-vacaciones-octubre.png` — Bloque Vacaciones: días pendientes y comparación por unidad.

## Personal

### Empleados y legajo

![Listado de empleados](img/personal-lista.png)

`/personal/empleados` · `img/personal-lista.png` — Listado con búsqueda y filtros; el resultado queda limitado al alcance del usuario. Abrí un empleado para ver su legajo.

![Listado de empleados como jefe de unidad](img/jefe-personal-lista.png)

`/personal/empleados` · `img/jefe-personal-lista.png` — La misma pantalla con perfil Jefe de unidad: menú y registros reducidos a su unidad asignada.

![Alta de empleado](img/personal-alta.png)

`/personal/empleados/nuevo` · `img/personal-alta.png` — Formulario de alta: datos obligatorios y opcionales, con validaciones junto a cada campo.

![Legajo de empleado, resumen](img/personal-legajo-resumen.png)

`/personal/empleados/[id]` · `img/personal-legajo-resumen.png` — Legajo 9001 de la demo: datos personales, historial y acciones habilitadas para el perfil.

![Legajo visto por el jefe de unidad](img/jefe-legajo-alcance.png)

`/personal/empleados/[id]` · `img/jefe-legajo-alcance.png` — El mismo legajo visto por el jefe de su unidad: solo se ven las secciones y acciones que su alcance habilita.

![Legajo propio del empleado](img/empleado-mi-legajo.png)

`/personal/empleados/[id]` · `img/empleado-mi-legajo.png` — El empleado consulta su propio legajo (9005 en la demo) sin acciones de administración.

![Edición de empleado](img/personal-legajo-editar.png)

`/personal/empleados/[id]/editar` · `img/personal-legajo-editar.png` — Edición de los datos personales del empleado.

![Baja de empleado](img/personal-legajo-baja.png)

`/personal/empleados/[id]/baja` · `img/personal-legajo-baja.png` — Baja con fecha y motivo. La demo muestra un aviso de entrega pendiente de devolución y **Guardar** deshabilitado mientras falten datos: leé los avisos antes de confirmar.

![Cambio de unidad](img/personal-cambiar-unidad.png)

`/personal/empleados/[id]/cambiar-unidad` · `img/personal-cambiar-unidad.png` — Nueva unidad, fecha de vigencia y motivo opcional.

![Cambio de categoría](img/personal-cambiar-categoria.png)

`/personal/empleados/[id]/cambiar-categoria` · `img/personal-cambiar-categoria.png` — Nueva categoría y fecha de vigencia.

![Horario del empleado](img/personal-legajo-horario.png)

`/personal/empleados/[id]/horario` · `img/personal-legajo-horario.png` — Editor de horario: vigencia, ciclo de semanas, reglas semanales y mensuales, excepciones puntuales (24/12/2026 en la demo) y vista previa.

### Entregas y devoluciones

![Nueva entrega](img/personal-entrega-nueva.png)

`/personal/empleados/[id]/entregas/nueva` · `img/personal-entrega-nueva.png` — Entrega de artículos o equipos con saldo del depósito visible.

![Devolución de una entrega](img/personal-entrega-devolucion.png)

`/personal/empleados/[id]/entregas/[lineaId]/devolucion` · `img/personal-entrega-devolucion.png` — Devolución sobre una línea de entrega pendiente (en la demo, el Notebook NB-001). `[lineaId]` identifica la línea, no la entrega.

### Categorías y precios

![Listado de categorías](img/personal-categorias.png)

`/personal/categorias` · `img/personal-categorias.png` — Listado con búsqueda, filtro de modalidad y estado, y acción de desactivar.

![Nueva categoría](img/personal-categoria-nueva.png)

`/personal/categorias/nueva` · `img/personal-categoria-nueva.png` — Alta de categoría: código, nombre, modalidad e importe inicial.

![Detalle de categoría](img/personal-categoria-detalle.png)

`/personal/categorias/[id]` · `img/personal-categoria-detalle.png` — Detalle con el historial de precios vigentes e históricos y el alta de una nueva vigencia.

![Edición de categoría](img/personal-categoria-editar.png)

`/personal/categorias/[id]/editar` · `img/personal-categoria-editar.png` — Edición del nombre; el precio se corrige solo si no está protegido por una liquidación cerrada.

## Disciplina

![Listado de faltas](img/disciplina-faltas.png)

`/disciplina/faltas` · `img/disciplina-faltas.png` — Listado con filtros de mes, texto, tipo y estado; abre el detalle de cada falta.

![Registro de falta](img/disciplina-falta-nueva.png)

`/disciplina/faltas/nueva` · `img/disciplina-falta-nueva.png` — Registro de una falta: empleado, tipo y fechas desde y hasta.

![Detalle de falta con justificación](img/disciplina-falta-detalle.png)

`/disciplina/faltas/[id]` · `img/disciplina-falta-detalle.png` — Detalle con la jornada programada del día y los certificados de la justificación. Capturada con el perfil RRHH: la visibilidad del registro depende del perfil y el alcance vigentes de cada usuario.

![Revisión de justificación por el jefe](img/jefe-falta-revision.png)

`/disciplina/faltas/[id]` · `img/jefe-falta-revision.png` — La misma falta vista por el jefe de la unidad, que revisa y resuelve la justificación.

![Listado de sanciones](img/disciplina-sanciones.png)

`/disciplina/sanciones` · `img/disciplina-sanciones.png` — Listado con filtros de texto, nivel y estado; la anulación con motivo conserva el historial.

![Nueva sanción](img/disciplina-sancion-nueva.png)

`/disciplina/sanciones/nueva` · `img/disciplina-sancion-nueva.png` — Registro de sanción: empleado, nivel, fechas y motivo.

![Configuración de disciplina](img/disciplina-configuracion.png)

`/disciplina/configuracion` · `img/disciplina-configuracion.png` — Administración de tipos de falta y niveles de sanción para usuarios autorizados.

## Vacaciones

![Solicitudes de vacaciones, perfil RRHH](img/vacaciones-solicitudes.png)

`/vacaciones/solicitudes` · `img/vacaciones-solicitudes.png` — Vista de quien aprueba: buscador de empleado, pestañas Pendientes, Aprobadas e Historial, y la solicitud pendiente de la demo (11/01/2027 al 15/01/2027) con acciones de aprobar y rechazar.

![Solicitudes de vacaciones, jefe de unidad](img/jefe-vacaciones-aprobacion.png)

`/vacaciones/solicitudes` · `img/jefe-vacaciones-aprobacion.png` — El jefe ve una solicitud pendiente dentro de su unidad y puede abrir las acciones de aprobación o rechazo. No puede pedir sus propias vacaciones desde este perfil.

![Solicitudes de vacaciones, empleado](img/empleado-vacaciones.png)

`/vacaciones/solicitudes` · `img/empleado-vacaciones.png` — El empleado ve sus solicitudes y puede cancelar la propia mientras esté pendiente. «Nueva solicitud» informa que no hay un período habilitado para pedir: estado de la demo, no un error.

![Formulario de vacaciones habilitado para empleado](img/empleado-vacaciones-formulario.png)

`/vacaciones/solicitudes` · `img/empleado-vacaciones-formulario.png` — Con saldo habilitado, el empleado puede elegir el período disponible y completar las fechas de una nueva solicitud.

![Calendario de vacaciones](img/vacaciones-calendario.png)

`/vacaciones/calendario` · `img/vacaciones-calendario.png` — Calendario mensual con las vacaciones dentro del alcance, filtrable por mes y unidad.

![Calendario con solicitud pendiente](img/vacaciones-calendario-enero.png)

`/vacaciones/calendario` · `img/vacaciones-calendario-enero.png` — Mes 01/2027: los días de una solicitud en estado Solicitada se pintan en amarillo.

![Calendario con solicitud aprobada](img/vacaciones-calendario-febrero.png)

`/vacaciones/calendario` · `img/vacaciones-calendario-febrero.png` — Mes 02/2027: los días de una solicitud Aprobada se pintan en verde.

![Configuración de vacaciones](img/vacaciones-configuracion.png)

`/vacaciones/configuracion` · `img/vacaciones-configuracion.png` — Período, cálculo de saldos, escala de antigüedad y grupos de cobertura para usuarios autorizados.

## Liquidación

### Planillas

![Listado de planillas](img/liquidacion-planillas.png)

`/liquidacion/planillas` · `img/liquidacion-planillas.png` — Listado de períodos con su estado; abre el detalle de cada planilla.

![Planillas con perfil Finanzas](img/finanzas-planillas.png)

`/liquidacion/planillas` · `img/finanzas-planillas.png` — La misma pantalla con perfil Finanzas: el menú queda limitado a consulta y pago.

![Detalle de planilla enviada a Finanzas](img/liquidacion-planilla-detalle.png)

`/liquidacion/planillas/[periodo]` · `img/liquidacion-planilla-detalle.png` — Planilla 11/2026 de la demo en estado enviada a Finanzas: pasos, totales, líneas y exportación a Excel.

![Desglose de una línea de planilla](img/liquidacion-planilla-detalle-desglose.png)

`/liquidacion/planillas/[periodo]` · `img/liquidacion-planilla-detalle-desglose.png` — La misma pantalla con «Ver desglose» expandido: remuneración bruta, aportes y costo laboral de una línea.

![Revisión de planilla por Finanzas](img/finanzas-planilla-revision.png)

`/liquidacion/planillas/[periodo]` · `img/finanzas-planilla-revision.png` — La planilla enviada vista por Finanzas, con las acciones de confirmar pago y devolver a borrador con motivo.

### Horas

![Horas del período](img/liquidacion-horas.png)

`/liquidacion/horas` · `img/liquidacion-horas.png` — Propuesta de horas desde el horario, con corrección motivada de valores.

![Horas de un empleado con planilla pagada](img/liquidacion-horas-empleado.png)

`/liquidacion/horas` · `img/liquidacion-horas-empleado.png` — Consulta del legajo 10001 en 10/2026: propuesta confirmada de 176 horas y aviso de horas congeladas porque la planilla del período ya está pagada.

![Carga de horas como jefe](img/jefe-horas-carga.png)

`/liquidacion/horas` · `img/jefe-horas-carga.png` — La carga de horas con perfil Jefe de unidad, limitada a los empleados de su alcance.

![Horas adicionales](img/liquidacion-horas-adicionales.png)

`/liquidacion/horas-adicionales` · `img/liquidacion-horas-adicionales.png` — Registro auditado de horas adicionales con minutos o tramo horario y motivo.

### Conceptos y tasas

![Conceptos y tasas](img/liquidacion-conceptos.png)

`/liquidacion/conceptos` · `img/liquidacion-conceptos.png` — Administración de conceptos, tasas, vigencias, asignaciones y presentismo para perfiles autorizados.

![Conceptos con perfil Finanzas](img/finanzas-conceptos.png)

`/liquidacion/conceptos` · `img/finanzas-conceptos.png` — La misma pantalla con perfil Finanzas.

> **Atención: porcentajes mostrados incorrectamente.** En estas capturas, algunas tasas aparecen expresadas en milésimas de punto sin convertir: por ejemplo, `11000 %` corresponde a **11 %**. No uses la cifra mostrada como porcentaje real; verificá la tasa con el responsable de liquidación. Las imágenes muestran el comportamiento actual de la interfaz, pendiente de corrección.

## Equipos

![Catálogo de artículos](img/equipos-articulos.png)

`/equipos/articulos` · `img/equipos-articulos.png` — Catálogo con búsqueda por código, serie, IMEI, patente o legajo, y existencias por depósito.

![Nuevo artículo](img/equipos-articulo-nuevo.png)

`/equipos/articulos/nuevo` · `img/equipos-articulo-nuevo.png` — Alta de artículo con unidad, seguimiento, renovación y variantes.

![Edición de artículo](img/equipos-articulo-editar.png)

`/equipos/articulos/[id]/editar` · `img/equipos-articulo-editar.png` — Edición de un artículo con variantes de talle (41 y 42 en la demo); el código no se modifica.

![Nuevo equipo identificado](img/equipos-equipo-nuevo.png)

`/equipos/articulos/equipos/nuevo` · `img/equipos-equipo-nuevo.png` — Alta de un equipo identificado por serie, IMEI, patente o chasis.

![Depósitos y existencias](img/equipos-depositos.png)

`/equipos/depositos` · `img/equipos-depositos.png` — Depósitos con existencias filtrables por artículo y variante.

![Nuevo depósito](img/equipos-deposito-nueva.png)

`/equipos/depositos/nueva` · `img/equipos-deposito-nueva.png` — Alta de depósito con código único y nombre.

![Edición de depósito](img/equipos-deposito-editar.png)

`/equipos/depositos/[id]/editar` · `img/equipos-deposito-editar.png` — Edición de los datos del depósito; el stock se mueve desde Movimientos, no desde acá.

![Libro de movimientos](img/equipos-movimientos.png)

`/equipos/movimientos` · `img/equipos-movimientos.png` — Libro de movimientos de existencias: ingresos, ajustes y traslados.

![Nuevo movimiento](img/equipos-movimiento-nuevo.png)

`/equipos/movimientos/nuevo` · `img/equipos-movimiento-nuevo.png` — Registro de un movimiento según su tipo, con artículo, depósitos y motivo.

![Renovaciones](img/equipos-renovaciones.png)

`/equipos/renovaciones` · `img/equipos-renovaciones.png` — Entregas vencidas y próximas a renovar, con acceso al legajo y al registro de renovación.

## Administración

![Datos de la empresa](img/administracion-empresa.png)

`/administracion/empresa` · `img/administracion-empresa.png` — Datos identificatorios y parámetros de la empresa activa, con carga de logo.

![Unidades de negocio](img/administracion-unidades.png)

`/administracion/unidades` · `img/administracion-unidades.png` — Listado de unidades con búsqueda y filtro de estado.

![Nueva unidad](img/administracion-unidad-nueva.png)

`/administracion/unidades/nueva` · `img/administracion-unidad-nueva.png` — Alta de unidad con código único y nombre.

![Edición de unidad](img/administracion-unidad-editar.png)

`/administracion/unidades/[id]/editar` · `img/administracion-unidad-editar.png` — Edición del nombre; el código queda de solo lectura.

![Listado de usuarios](img/administracion-usuarios.png)

`/administracion/usuarios` · `img/administracion-usuarios.png` — Usuarios de la empresa activa con perfil, estado y acciones de activación, desactivación y restablecimiento de contraseña.

![Invitación de usuario](img/administracion-usuario-nuevo.png)

`/administracion/usuarios/nuevo` · `img/administracion-usuario-nuevo.png` — Invitación: correo, perfil, unidades y legajo opcional; el destinatario acepta mediante un enlace.

![Edición de usuario](img/administracion-usuario-editar.png)

`/administracion/usuarios/[id]/editar` · `img/administracion-usuario-editar.png` — Edición del perfil y de las unidades asignadas de un jefe de unidad (unidad DEP en la demo).

## Mi perfil y recibos

![Recibos propios](img/empleado-recibos.png)

`/miperfil/recibos` · `img/empleado-recibos.png` — Recibos propios de las planillas pagadas, disponibles para quien tiene legajo vinculado.

![Desglose de un recibo](img/empleado-recibo-desglose.png)

`/miperfil/recibos` · `img/empleado-recibo-desglose.png` — La misma pantalla con «Ver desglose» expandido (recibo de 10/2026 en la demo) y el enlace de descarga del PDF.

## Plataforma

Pantallas del super admin; la plataforma no muestra ni opera datos internos de personal de las empresas.

![Resumen de empresas de la plataforma](img/plataforma.png)

`/plataforma` · `img/plataforma.png` — Resumen con conteos por empresa (en la demo, «RRHH Demo S.A.» y «Segunda Demo S.A.»), tabla de empresas con estado y acciones de suspensión, e invitación de otro primer administrador.

![Nueva empresa](img/plataforma-empresa-nueva.png)

`/plataforma/empresas/nueva` · `img/plataforma-empresa-nueva.png` — Alta de empresa con sus datos comerciales y los de su primer administrador; luego se sigue el proceso de invitación.

## Redirecciones y estados especiales

- **`/plataforma/empresas` redirige a `/plataforma`.** El listado de empresas no tiene pantalla propia: la dirección lleva al resumen de plataforma, que ya incluye la tabla de empresas. Por eso `plataforma.png` cubre ambas rutas y no hay captura dedicada.
- **`/miperfil/recibos/[linea]` no es una pantalla.** Esa ruta expone directamente la descarga del PDF del recibo. El detalle se consulta en la misma pantalla de recibos con «Ver desglose» (`empleado-recibo-desglose.png`).
- **Perfiles con alcance reducido.** Las capturas `jefe-*` y `empleado-*` muestran la misma pantalla que las generales con un perfil distinto: cambian el menú, las columnas y las acciones disponibles. Es el efecto esperado del alcance, no pantallas separadas.
- **Detalle de falta capturado con RRHH.** En `/disciplina/faltas/[id]` la visibilidad y las acciones sobre un registro dependen del perfil y el alcance; la captura principal usa el perfil RRHH y la complementaria, el jefe de la unidad.
- **Estados de registros visibles en la demo.** Solicitud de vacaciones Solicitada (amarillo) y Aprobada (verde) en el calendario; planilla enviada a Finanzas en el detalle; horas congeladas por planilla pagada en Horas; y capturas del empleado con y sin período de vacaciones habilitado, tomadas en momentos distintos.
- **Valores vacíos esperados.** En el inicio de la demo el período corriente no tiene planilla pagada y el costo laboral muestra «—».

## Pendientes de captura

La ruta `/plataforma/empresas` no tiene captura propia porque redirige a `/plataforma`, cuyo resumen sí está capturado.
