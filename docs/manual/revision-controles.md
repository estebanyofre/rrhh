# Bitácora de revisión de controles

[Volver a cobertura](cobertura.md). Revisión estática del código en la rama local, sobre la base `d27e462`. No sustituye una prueba en navegador con datos de demostración. «Revisada» aquí significa que se contrastaron controles visibles y validaciones relevantes contra los archivos citados; **no** afirma que cada caso de negocio haya sido probado.

## Revisadas en esta pasada

| Pantalla | Evidencia consultada | Hallazgo o comprobación incorporada |
|---|---|---|
| `/vacaciones/solicitudes` | `src/components/vacaciones/FormularioSolicitud.tsx`, `ListaSolicitudes.tsx`, `ListaRevisionSolicitudes.tsx`, `src/app/(app)/vacaciones/solicitudes/acciones.ts` | Fechas inclusivas, saldo, botones de revisión, motivo de rechazo y advertencia de cobertura. |
| `/vacaciones/calendario` | `src/app/(app)/vacaciones/calendario/page.tsx`, `src/components/vacaciones/CalendarioVacaciones.tsx` | Selector de mes/unidad, flechas, leyenda y detalle «Ausentes por día» en móvil. |
| `/vacaciones/configuracion` | `src/app/(app)/vacaciones/configuracion/page.tsx`, `acciones.ts`, `src/components/vacaciones/FormularioEscala.tsx`, `FormularioSaldos.tsx`, `ListaSaldos.tsx`, `FormularioGrupoCobertura.tsx`, `ListaGruposCobertura.tsx` | Límites de escala, controles por pestaña, al menos un integrante y acciones de grupos. |
| `/liquidacion/planillas` | `src/app/(app)/liquidacion/planillas/page.tsx`, `src/components/liquidacion/FormularioGenerarPlanilla.tsx` | Período, generación y apertura de detalle. |
| `/liquidacion/planillas/[periodo]` | `src/app/(app)/liquidacion/planillas/[periodo]/page.tsx`, `../acciones.ts`, `src/components/liquidacion/VistaPlanilla.tsx`, `FormulariosLineaPlanilla.tsx`, `FormularioDecisionPresentismo.tsx`, `FormularioEstadoPlanilla.tsx`, `ConfirmacionPagoPlanilla.tsx` | Desglose, alerta, importe de ajuste distinto de cero, devolución y fecha de pago. |
| `/liquidacion/horas` | `src/components/liquidacion/HorasPeriodo.tsx`, `src/app/(app)/liquidacion/horas/acciones.ts` | Período, selección, propuesta, horas y motivo. |
| `/liquidacion/horas-adicionales` | `src/components/liquidacion/FormularioHorasAdicionales.tsx`, `src/app/(app)/liquidacion/horas-adicionales/acciones.ts` | Minutos, tramo con extremos distintos, solapamiento y motivo. |
| `/liquidacion/conceptos` | `src/app/(app)/liquidacion/conceptos/page.tsx`, `acciones.ts`, `src/components/liquidacion/ListaConceptos.tsx`, `FormularioConcepto.tsx`, `DetalleConceptoConfigurable.tsx`, `FormularioTasa.tsx`, `FormularioPresentismo.tsx` | Filtros, alta, vigencia, asignación, tasas y límites de presentismo; no hay editor visual de recargos. |
| `/administracion/empresa` | `src/components/organizacion/FormularioEmpresa.tsx`, `PanelLogoEmpresa.tsx` | Nombre, CUIT, botones y logo con tipos y tamaño. |
| `/administracion/unidades` | `src/app/(app)/administracion/unidades/page.tsx`, `acciones.ts`, `src/components/organizacion/ListaUnidades.tsx` | Búsqueda, estado, edición y desactivación con restricciones. |
| `/administracion/unidades/nueva` | `src/components/organizacion/FormularioAltaUnidad.tsx`, `src/app/(app)/administracion/unidades/acciones.ts` | Código, nombre, duplicados y guardar/cancelar. |
| `/administracion/unidades/[id]/editar` | `src/components/organizacion/FormularioNombreUnidad.tsx`, `src/app/(app)/administracion/unidades/acciones.ts` | Nombre obligatorio, código fijo y guardar/cancelar. |
| `/administracion/usuarios` | `src/app/(app)/administracion/usuarios/page.tsx`, `acciones.ts`, `src/components/acceso/ListaUsuarios.tsx`, `AccionRecuperacion.tsx` | Filtros, acciones de Admin, pendientes y enlace de recuperación de un solo uso. |
| `/administracion/usuarios/nuevo` | `src/components/acceso/FormularioInvitarUsuario.tsx`, `src/app/(app)/administracion/usuarios/acciones.ts` | Campos obligatorios, legajo opcional, unidades y límite de envío. |
| `/administracion/usuarios/[id]/editar` | `src/components/acceso/FormularioPerfilUsuario.tsx`, `src/app/(app)/administracion/usuarios/acciones.ts` | Perfil, al menos una unidad para jefe y botones. |

## Personal revisado en la siguiente pasada

| Pantalla | Evidencia consultada | Hallazgo o comprobación incorporada |
|---|---|---|
| `/personal/empleados` | `src/app/(app)/personal/empleados/page.tsx`, `src/components/personal/ListaEmpleados.tsx` | Filtros, enlace al legajo, edición y baja solo para activos. |
| `/personal/empleados/nuevo` | `src/app/(app)/personal/empleados/nuevo/page.tsx`, `src/app/(app)/personal/empleados/nuevo/acciones.ts`, `src/components/personal/FormularioEmpleado.tsx` | Prerrequisitos, ingreso no posterior al mes actual y dos acciones de creación. |
| `/personal/empleados/[id]` | `src/app/(app)/personal/empleados/[id]/page.tsx`, `src/app/(app)/personal/empleados/[id]/acciones.ts`, `src/components/personal/FormularioDocumentoLegajo.tsx` | Pestañas, descargas, adjuntos y acciones del legajo. |
| `/personal/empleados/[id]/editar` | `src/app/(app)/personal/empleados/[id]/editar/page.tsx`, `src/app/(app)/personal/empleados/[id]/editar/acciones.ts`, `src/components/personal/FormularioEmpleado.tsx` | Datos editables, retorno a Datos y enlaces sin guardar. |
| `/personal/empleados/[id]/baja` | `src/app/(app)/personal/empleados/[id]/baja/page.tsx`, `src/app/(app)/personal/empleados/[id]/acciones.ts`, `src/components/personal/FormularioBajaEmpleado.tsx` | Egreso posterior al ingreso, asignaciones futuras, aviso de devolución y retorno a Historia. |
| `/personal/empleados/[id]/cambiar-unidad` | `src/app/(app)/personal/empleados/[id]/cambiar-unidad/page.tsx`, `src/app/(app)/personal/empleados/[id]/cambiar-unidad/acciones.ts`, `src/components/personal/FormularioCambioAsignacion.tsx` | Destino activo, vigencia posterior, motivo opcional y retorno a Historia. |
| `/personal/empleados/[id]/cambiar-categoria` | `src/app/(app)/personal/empleados/[id]/cambiar-categoria/page.tsx`, `src/app/(app)/personal/empleados/[id]/cambiar-categoria/acciones.ts`, `src/components/personal/FormularioCambioAsignacion.tsx` | Categoría activa, vigencia posterior, motivo opcional y retorno a Historia. |
| `/personal/empleados/[id]/horario` | `src/app/(app)/personal/empleados/[id]/horario/page.tsx`, `src/app/(app)/personal/empleados/[id]/horario/acciones.ts`, `src/components/personal/FormularioHorario.tsx`, `src/domain/personal/Horario.ts` | Vigencia, tramos por defecto y válidos, reglas duplicadas, excepciones y vista previa. |
| `/personal/categorias` | `src/app/(app)/personal/categorias/page.tsx`, `src/components/personal/ListaCategorias.tsx` | Filtros y acciones de tarjeta, incluida confirmación de desactivación. |
| `/personal/categorias/nueva` | `src/app/(app)/personal/categorias/nueva/page.tsx`, `src/app/(app)/personal/categorias/acciones.ts`, `src/components/personal/FormularioCategoria.tsx` | Código único, modalidad, importe positivo y primer día del mes. |
| `/personal/categorias/[id]` | `src/app/(app)/personal/categorias/[id]/page.tsx`, `src/app/(app)/personal/categorias/[id]/acciones.ts`, `src/components/personal/FormularioNuevoPrecio.tsx`, `src/components/personal/FormularioDesactivarCategoria.tsx` | Precio posterior al inicio abierto, formulario condicional y desactivación directa. |
| `/personal/categorias/[id]/editar` | `src/app/(app)/personal/categorias/[id]/editar/page.tsx`, `src/app/(app)/personal/categorias/[id]/acciones.ts`, `src/components/personal/FormularioEditarCategoria.tsx` | Nombre editable, precio protegido y acceso a nueva vigencia. |

## Equipos y entregas revisados en la siguiente pasada

| Pantalla | Evidencia consultada | Hallazgo o comprobación incorporada |
|---|---|---|
| `/equipos/articulos` | `src/app/(app)/equipos/articulos/page.tsx`, `src/components/entregas/ListaArticulos.tsx`, `src/components/entregas/ListaEquipos.tsx` | Alcance de búsqueda, Modificar, Borrar y baja de equipo con confirmación. |
| `/equipos/articulos/nuevo` | `src/app/(app)/equipos/articulos/nuevo/page.tsx`, `src/components/entregas/FormularioCatalogo.tsx`, `src/app/(app)/equipos/articulos/acciones.ts` | Campos de artículo, plazos y regreso al listado. |
| `/equipos/articulos/[id]/editar` | `src/app/(app)/equipos/articulos/[id]/editar/page.tsx`, `src/components/entregas/FormularioCatalogo.tsx`, `src/app/(app)/equipos/articulos/acciones.ts` | Código de solo lectura y conservación de entregas anteriores. |
| `/equipos/articulos/equipos/nuevo` | `src/app/(app)/equipos/articulos/equipos/nuevo/page.tsx`, `src/components/entregas/FormularioCatalogo.tsx`, `src/app/(app)/equipos/articulos/acciones.ts` | Artículo identificado, depósito, código único y datos opcionales. |
| `/equipos/depositos` | `src/app/(app)/equipos/depositos/page.tsx`, `src/components/entregas/ListaDepositos.tsx`, `src/app/(app)/equipos/depositos/acciones.ts` | Filtros de existencias, Modificar y Borrar con confirmación. |
| `/equipos/depositos/nueva` | `src/app/(app)/equipos/depositos/nueva/page.tsx`, `src/components/entregas/FormularioCatalogo.tsx`, `src/app/(app)/equipos/depositos/acciones.ts` | Código, nombre, crear y volver. |
| `/equipos/depositos/[id]/editar` | `src/app/(app)/equipos/depositos/[id]/editar/page.tsx`, `src/components/entregas/FormularioCatalogo.tsx`, `src/app/(app)/equipos/depositos/acciones.ts` | Código y nombre editables sin alterar movimientos. |
| `/equipos/movimientos` | `src/app/(app)/equipos/movimientos/page.tsx` | Libro de solo lectura y acceso a nuevo movimiento. |
| `/equipos/movimientos/nuevo` | `src/app/(app)/equipos/movimientos/nuevo/page.tsx`, `src/components/entregas/FormularioStock.tsx`, `src/app/(app)/equipos/depositos/acciones.ts`, `src/application/entregas/GestionarEntregas.ts` | Tipo, variantes, cantidades, motivo, depósitos y guardar. |
| `/equipos/renovaciones` | `src/app/(app)/equipos/renovaciones/page.tsx` | Listas sin filtros, enlace al legajo y registro de renovación. |
| `/personal/empleados/[id]/entregas/nueva` | `src/app/(app)/personal/empleados/[id]/entregas/nueva/page.tsx`, `src/app/(app)/personal/empleados/[id]/entregas/acciones.ts`, `src/components/entregas/FormularioEntrega.tsx` | Fecha, constancia, líneas 1–50, condiciones de stock y guardado conjunto. |
| `/personal/empleados/[id]/entregas/[lineaId]/devolucion` | `src/app/(app)/personal/empleados/[id]/entregas/[lineaId]/devolucion/page.tsx`, `src/app/(app)/personal/empleados/[id]/entregas/acciones.ts`, `src/components/entregas/FormularioDevolucion.tsx`, `src/application/entregas/GestionarEntregas.ts`, `supabase/migrations/20261212120100_entregas_equipos_funciones.sql` | Fecha posterior a entrega, depósito obligatorio para apta, estados y retorno al legajo. |

## Acceso y selección revisados

| Pantalla | Evidencia consultada | Hallazgo o comprobación incorporada |
|---|---|---|
| `/login` | `src/app/(acceso)/login/page.tsx`, `src/app/(acceso)/login/acciones.ts`, `src/components/acceso/FormularioAcceso.tsx` | Correo, contraseña, acceso, errores y enlace de recuperación. |
| `/auth/recuperar` | `src/app/(acceso)/auth/recuperar/page.tsx`, `src/app/(acceso)/auth/recuperar/acciones.ts`, `src/components/acceso/FormularioRecuperacion.tsx` | Correo válido, respuesta genérica y retorno al acceso. |
| `/auth/aceptar` | `src/app/(acceso)/auth/aceptar/page.tsx`, `src/app/(acceso)/auth/aceptar/acciones.ts`, `src/components/acceso/FormularioInvitacion.tsx` | Enlace, mínimo de ocho caracteres y máximo de 72 bytes; recuperación no reactiva membresías. |
| `/empresas` | `src/app/(empresas)/empresas/page.tsx`, `src/app/(empresas)/empresas/acciones.ts` | Invitaciones, membresías, acciones y bloqueo por empresa suspendida. |
| `/sin-permiso` | `src/app/(app)/sin-permiso/page.tsx`, `src/components/acceso/SinPermiso.tsx` | Mensaje, solicitud de habilitación y regreso al inicio. |

## Disciplina revisada

| Pantalla | Evidencia consultada | Hallazgo o comprobación incorporada |
|---|---|---|
| `/disciplina/faltas` | `src/app/(app)/disciplina/faltas/page.tsx`, `src/app/(app)/disciplina/faltas/acciones.ts`, `src/components/disciplina/ListaFaltas.tsx`, `src/components/disciplina/CalendarioFaltas.tsx` | Filtros, navegación mensual, detalle y confirmación de borrado. |
| `/disciplina/faltas/nueva` | `src/app/(app)/disciplina/faltas/nueva/page.tsx`, `src/app/(app)/disciplina/faltas/acciones.ts`, `src/components/disciplina/FormularioRegistroFalta.tsx` | Selección, fechas, inicio no futuro, solapamientos y resultado al guardar. |
| `/disciplina/faltas/[id]` | `src/app/(app)/disciplina/faltas/[id]/page.tsx`, `src/app/(app)/disciplina/faltas/[id]/acciones.ts`, `src/app/(app)/disciplina/faltas/[id]/revision.ts`, `src/app/(app)/disciplina/faltas/[id]/eliminar.ts`, `src/components/disciplina/FormularioJustificacion.tsx`, `src/components/disciplina/FormularioRevision.tsx`, `src/components/disciplina/FormularioBorrarFalta.tsx` | Estados, certificado, revisión, casilla de borrado y restricción de período pagado. |
| `/disciplina/sanciones` | `src/app/(app)/disciplina/sanciones/page.tsx`, `src/app/(app)/disciplina/sanciones/acciones.ts`, `src/components/disciplina/ListaSanciones.tsx` | Filtros, anulación definitiva con motivo y permiso de RRHH. |
| `/disciplina/sanciones/nueva` | `src/app/(app)/disciplina/sanciones/nueva/page.tsx`, `src/app/(app)/disciplina/sanciones/acciones.ts`, `src/components/disciplina/FormularioRegistroSancion.tsx` | Fechas del hecho y aplicación, motivo, selección y confirmación. |
| `/disciplina/configuracion` | `src/app/(app)/disciplina/configuracion/page.tsx`, `src/app/(app)/disciplina/configuracion/acciones.ts`, `src/components/disciplina/FormularioCatalogo.tsx` | Nombre y números válidos, edición, confirmación y conservación de condiciones anteriores. |

## Inicio, indicadores, recibos y plataforma revisados

| Pantalla | Evidencia consultada | Hallazgo o comprobación incorporada |
|---|---|---|
| `/` | `src/app/(app)/page.tsx`, `src/components/inicio/Inicio.tsx` | Filtros por perfil, enlaces, panel personal y límite de tres elementos. |
| `/indicadores` | `src/app/(app)/indicadores/page.tsx`, `src/components/indicadores/PantallaIndicadores.tsx`, `src/application/indicadores/FiltrosIndicadores.ts`, `src/application/indicadores/ExportarIndicadores.ts` | Períodos calendario, filtros, bloques, exportación y protección de importes. |
| `/miperfil/recibos` | `src/app/(app)/miperfil/recibos/page.tsx` | Requisito de legajo y permiso, detalle desplegable y descarga de PDF. |
| `/plataforma` | `src/app/(plataforma)/plataforma/page.tsx`, `src/app/(plataforma)/plataforma/acciones.ts` | Resumen, invitación, cancelación directa y confirmación de estado. |
| `/plataforma/empresas` | `src/app/(plataforma)/plataforma/empresas/page.tsx` | Redirección al resumen de plataforma. |
| `/plataforma/empresas/nueva` | `src/app/(plataforma)/plataforma/empresas/nueva/page.tsx`, `src/app/(plataforma)/plataforma/acciones.ts` | Campos de empresa y administrador, validación, creación y cancelar. |

## Contraste en navegador con datos ficticios

Se realizaron recorridos Playwright de **solo lectura** en una instalación demo aislada. Se abrieron formularios y diálogos, se cancelaron las acciones y se descargaron archivos de consulta; **no se enviaron guardados en esta pasada**. Las comprobaciones siguientes acreditan la presencia y el comportamiento observado de esos controles, no el resultado de registrar, borrar o pagar.

| Pantallas o módulos | Comprobado en navegador | Pendiente de prueba funcional |
|---|---|---|
| Acceso y empresas | Campos de acceso, error de credenciales, enlace y formulario de recuperación, selección de empresa. | Envío de recuperación y aceptación o rechazo de membresías en esta pasada. |
| Inicio e indicadores | Cambio de período, filtros y bloques; descarga CSV para perfiles habilitados y ausencia del botón para jefe. | Comprobar el cálculo de agrupación trimestral y sus resultados. |
| Personal y categorías | Búsqueda, alta y edición visibles, pestañas, baja y cambios de asignación; vista previa de horario; formulario de categoría y nuevo precio. | Guardar legajos, bajas, asignaciones, horarios, categorías o precios. |
| Disciplina | Listado y calendario de faltas, formularios, revisión con jornada y minutos, confirmación de borrado; formulario de sanción, anulación y edición de nivel abiertos sin confirmar. | Justificación propia, registros, aprobación, rechazo, borrado y anulación. Admin recibió «No encontrado» al intentar abrir un detalle de falta; RRHH y jefe sí pudieron consultar los casos probados. TK-45 corrigió el detalle para ADMIN (migración `20261212170000`); queda re-comprobarlo en navegador. |
| Vacaciones | Contador de tres días, formularios y diálogos de revisión, calendario y navegación mensual; vista de saldos y edición descartada de escala. | En esta pasada no se confirmó ninguna solicitud, aprobación, rechazo, cálculo de saldos ni cambio de escala o cobertura; queda por comprobar la advertencia de cobertura mínima. |
| Liquidación | Estados de planilla, desglose, formularios de ajuste y devolución, diálogo de pago cancelado, exportación Excel, inmutabilidad visible de pagada; formularios de horas, conceptos y presentismo, y simulación sin guardar. | Transiciones y guardados de planilla, horas, conceptos y presentismo; asignación de bonificación y decisiones de presentismo en borrador. |
| Equipos | Catálogos, búsqueda, libro de movimientos, tipos de movimiento, renovaciones y formularios de entrega y devolución. | Guardar movimientos, entregas, devoluciones, catálogos o bajas. |
| Administración y plataforma | Formularios de empresa, unidades, usuarios y alta de empresa; confirmaciones de recuperación, suspensión y reactivación abiertas y canceladas. | Guardar cambios, generar enlaces, invitar, crear empresa o cambiar estados en esta pasada. |
| Mis recibos | Desglose y descarga PDF de una planilla pagada. | No hay guardados en esta pantalla. |

En el listado y algunos detalles de conceptos se observó que tasas en milésimas se muestran como porcentaje sin convertir; la advertencia está en [Conceptos, tasas y presentismo](pantallas.md#conceptos-tasas-y-presentismo) y en la [galería](capturas.md#liquidación). Los resultados detallados de la pasada se generaron fuera del repositorio, en el directorio de evidencia de la demo; no contienen credenciales.

### Guardados comprobados en la demo aislada

Una pasada posterior sí envió operaciones con datos ficticios, usando la aplicación de demostración separada. La base local habitual se comprobó antes y después sin cambios en los registros de artículos, depósitos y movimientos.

| Ruta | Operación y resultado observado | Aún pendiente |
|---|---|---|
| `/equipos/articulos/nuevo` | Se creó un artículo por cantidad, con renovación de 12 meses y variantes; apareció la confirmación y la fila en el catálogo. | Otras combinaciones de artículo y desactivación. |
| `/equipos/articulos/[id]/editar` | Se cambió el nombre y se agregó una variante; el código estaba bloqueado y la grilla reflejó los cambios. | Desactivación y efectos sobre entregas históricas. |
| `/equipos/depositos/nueva` | Se creó un depósito y apareció activo con saldo inicial cero. | Desactivación y otras validaciones. |
| `/equipos/depositos/[id]/editar` | Se modificó el nombre y apareció la confirmación; el código era editable. | Cambio efectivo de código y desactivación. |
| `/equipos/movimientos/nuevo` | Se ingresaron 10 unidades y se ajustaron −2 con motivo; el libro mostró ambos movimientos y el saldo quedó en 8. Un ajuste de −999 se rechazó por stock insuficiente sin agregar movimiento; campos requeridos vacíos bloquearon el envío. | Traslado y otras combinaciones de stock. |
| `/equipos/depositos` y `/equipos/movimientos` | Se consultaron las existencias y el libro tras los movimientos; se comprobó el filtro y su limpieza. | Otros filtros y acciones. |

Vacaciones, en la misma demo aislada y con datos ficticios:

| Ruta | Operación y resultado observado | Aún pendiente |
|---|---|---|
| `/vacaciones/solicitudes` (Empleado) | Con fechas `01/03/2027` a `03/03/2027` el contador mostró «3 días pedidos · quedan 11»; **Solicitar vacaciones** respondió «Solicitud enviada.». | Rechazo, cancelación y advertencia de cobertura. |
| `/vacaciones/solicitudes` (RRHH) | La solicitud apareció en Pendientes; **Aprobar** → **Aprobar solicitud** la dejó como Aprobada con las fechas visibles. | Verificar el descuento exacto del saldo y el rechazo con motivo. |

Pasada posterior de Vacaciones y Disciplina (demo aislada, datos ficticios):

| Ruta | Resultado observado |
|---|---|
| `/vacaciones/solicitudes` | **Rechazar** exige motivo: sin él el diálogo no confirma (el aviso es el nativo del navegador; corregido en TK-49: ahora la app muestra «Ingresá el motivo del rechazo.»); con motivo, la solicitud pasó a Rechazada en Historial. **Cancelar** → **Cancelar solicitud** dejó la propia en Cancelada. |
| `/vacaciones/configuracion` | **Calcular saldos del período** mostró «Saldos calculados para 2026.»; se creó y editó un grupo de cobertura («El grupo quedó creado y activo.», «Los cambios del grupo quedaron guardados.»); un valor de 40000 días en la escala mostró «Ingresá entre 1 y 32767 días corridos.» sin guardar. |
| `/disciplina/faltas/nueva` | Se registró una falta («Falta registrada.»); repetirla mostró «Ya hay una falta que coincide con parte del período.». |
| `/disciplina/faltas/[id]` | **Aprobar justificación** dejó el estado en «justificada»; no se vio el aviso «Revisión guardada.» tras refrescar (corregido en TK-49: el aviso se muestra fuera del formulario). |
| `/disciplina/sanciones` y `/nueva` | Se registró una sanción («Sanción registrada.») y **Anular** → **Anular definitivamente** con motivo la dejó Anulada. |

Observación: el Historial mostró el período 2025 para una solicitud de septiembre de 2027; no está explicado cómo se asigna el período y no se confirmó si es un artefacto de los datos demo.

Pasada posterior de Personal, Liquidación y Administración (demo aislada, datos ficticios; sin Plataforma y sin cerrar ni enviar planillas):

| Ruta | Resultado observado |
|---|---|
| `/personal/empleados/nuevo` y legajo | Un DNI de 7 dígitos se rechazó; el alta con DNI válido creó el legajo. La edición persistió el teléfono (visible al reabrir **Editar datos**; en la pestaña Datos no se veía —corregido en TK-49: ahora se muestra allí—). Cambiar categoría y unidad y registrar la baja guardaron y abrieron Historia. |
| `/liquidacion/planillas/[periodo]` | En borrador, el ajuste de `1500,50` dejó «Ajustes $ 1.500,50» al recargar. El bloque «Agregar ajuste» está dentro de **Ver desglose**. |
| `/liquidacion/horas` y `/horas-adicionales` | Se guardaron 152 h con motivo («Guardadas: 152 h · origen manual») y una carga de 90 minutos; esta última se ve al recargar o reseleccionar al empleado. |
| `/liquidacion/conceptos` | Se creó un concepto de bonificación y se asignó por categoría; la tasa `11,75` de un aporte se guardó y el listado la mostró como `11750 %` (defecto de visualización ya advertido). |
| `/administracion/*` | Se guardó el nombre de fantasía de la empresa, se creó y renombró una unidad (el código no se edita) y se invitó un usuario sin envío por correo y luego se editó a Jefe de unidad con una unidad. Sin envío por correo no se vio el enlace. |

Pendiente: Plataforma y las transiciones de planilla (enviar, devolver, pagar) siguen sin probarse con guardado.

Nota: la prueba de solicitud y aprobación se ejecutó dos veces, por lo que el período de la demo pudo quedar con una solicitud pendiente adicional de la misma persona. La evidencia de vacaciones está en `evidencia/guardados-vacaciones-resultado.json`.

La evidencia detallada de esta pasada está en `evidencia/guardados-equipos-resultado.json` y `evidencia/guardados-equipos-retest.json` del directorio de la demo, junto con capturas de confirmaciones. Estos archivos no son parte del repositorio; esta tabla resume los resultados sin incluir credenciales.

## Pendiente de esta auditoría

Las 56 rutas tienen revisión estática registrada; esto no sustituye pruebas funcionales ni garantiza que cada caso de negocio esté cubierto. La [galería de capturas](capturas.md) incluye imágenes autenticadas con datos ficticios y sus estados; una captura acredita lo que se veía en ese momento, no que se haya ejecutado cada botón ni comprobado el resultado de cada ejemplo. Quedan pendientes los guardados y casos señalados arriba, además de contrastar los ejemplos nuevos cuando se incorporen. El índice de cobertura verifica estructura, no exactitud semántica.
