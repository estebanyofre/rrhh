# RRHH · Plan de mejoras operativas y de liquidación

**Estado:** propuesto para revisión. Este plan amplía el [plan de implementación original](06-plan-de-implementacion.md) y parte de los recorridos existentes de Personal, Disciplina, Vacaciones y Liquidación.

## Objetivo

Configurar cómo trabaja cada empleado, usar ese horario para preparar las horas del período, simplificar las pantallas operativas y hacer trazable el impacto de faltas, conceptos y presentismo en la planilla. Permitir además que Admin cargue vacaciones de otros empleados y que se controle la cobertura en fechas coincidentes.

## Hitos y dependencias

| Hito | Tickets, en orden de dependencias | Demostración para aprobar el hito |
|---|---|---|
| 1 · Operación diaria | M1.1 Buscador de empleados; M1.2 Disciplina; M1.3 Precio de categoría; M1.4 Vacaciones por Admin (depende de M1.1) | Buscar un legajo desde varios formularios, guardar ambos indicadores de un tipo de falta, cargar vacaciones como Admin y agregar un precio para el siguiente período. |
| 2 · Horarios, faltas y horas | M2.1 Horarios; M2.2 Faltas y horas adicionales (depende de M2.1 y M1.2); M2.3 Horas trabajadas (depende de M1.1, M2.1 y M2.2) | Dos semanas con turnos distintos, un sábado de por medio, un sábado al mes, una falta, horas adicionales y una corrección manual trazable. |
| 3 · Cobertura de vacaciones | M3.1 Incompatibilidades (depende de M1.4; de M2.1 solo si la cobertura depende de jornadas programadas) | Dos gomeros solicitan fechas coincidentes: se aplica la política acordada y se verifica con dos resoluciones simultáneas. |
| 4 · Conceptos y presentismo | M4.1 Conceptos y tasas; M4.2 Presentismo (depende de M4.1 y M2.3) | Comparar el efecto de un concepto en la remuneración bruta y otro en el neto a pagar; aplicar un presentismo y descartar otro; verificar el desglose al pagar. |
| 5 · Validación de punta a punta | M5.1 depende de los anteriores | Comparar un período completo con un cálculo acordado por RRHH y Finanzas, preservando planillas pagadas y cargas históricas. |

Los tickets sin dependencias entre sí pueden avanzar por separado. Al terminar cada hito se muestra la demostración y se espera la aprobación antes de darlo por cerrado. Los códigos `M` identifican tickets de este plan; los `RN-*` y `UC-*` definitivos se documentan al resolver las reglas pendientes.

## Hito 1 · Operación diaria

**Estado del hito:** aprobado por el usuario. M1.1–M1.4 están implementados e integrados en `main`: M1.1 (ticket #8, PR #14), M1.2 (ticket #9, PR #17), M1.3 (ticket #10, PR #16) y M1.4 (ticket #11, PR #15). Demo conjunta ejecutada en un Supabase local aislado.

**Demo conjunta (TK-20):** Playwright confirmó la búsqueda sin tilde y la selección y paginación por teclado en Faltas, y la búsqueda por apellido en Vacaciones. Admin guardó los dos indicadores de un tipo de falta y RRHH guardó el peso de un nivel de sanción; ambos cambios persistieron al recargar. La categoría mostró el precio protegido y guardó una nueva vigencia desde el 01/03/2027, cerrando la anterior el 28/02/2027. Admin cargó cinco días de vacaciones como solicitud pendiente; RRHH la aprobó y el saldo pasó de 21 a 16 días. También se verificó la autogestión del Empleado. `npm run build` pasó; los recorridos de búsqueda, disciplina y vacaciones se verificaron con el build de producción.

### M1.1 · Buscador de empleados reutilizable

**Estado:** implementado e integrado en `main` mediante [PR #14](https://github.com/estebanyofre/rrhh/pull/14) ([ticket #8](https://github.com/estebanyofre/rrhh/issues/8)).

- Reemplazar los selectores de empleados en registro de faltas, sanciones, solicitudes de vacaciones e invitación vinculada a legajo. Inventariar otros formularios o filtros que seleccionen un empleado, e incorporar el buscador en los nuevos recorridos de horas y cobertura.
- Buscar por nombres, apellido o número de legajo, con coincidencias parciales, insensible a mayúsculas y tildes en nombres. Mostrar nombre completo y legajo para distinguir homónimos. Paginar si hay más coincidencias; preservar legajos con ceros a la izquierda o prefijos.
- Mostrar carga, sin coincidencias, error y selección actual; permitir limpiar, recorrer y seleccionar con teclado, lector de pantalla o tacto. Una respuesta tardía no reemplaza resultados de una búsqueda más reciente.
- Reutilizar la búsqueda de Personal cuando preserve los permisos requeridos. Consultar con el permiso, alcance y elegibilidad del formulario; una invitación, por ejemplo, solo muestra legajos vinculables. Enviar el identificador de la opción elegida y volver a validarlo al guardar. Probar que el jefe no puede encontrar ni seleccionar un legajo ajeno, incluso enviando el identificador directamente.

### M1.2 · Configuración de disciplina: guardado y reglas

**Estado:** implementado e integrado en `main` mediante [PR #17](https://github.com/estebanyofre/rrhh/pull/17) ([ticket #9](https://github.com/estebanyofre/rrhh/issues/9)).

- Reproducir desde `/disciplina/configuracion` el fallo reportado de **Guardar** con Admin y RRHH. Con un recorrido de navegador, seguir el envío de ambos catálogos hasta la acción de servidor y PostgreSQL. Agregar la prueba de regresión antes de corregir la causa.
- Separar «Tipos de falta» y «Niveles de sanción». Usar listados compactos con un editor por registro y acciones visibles **Guardar** y **Cancelar**. Mostrar guardado en curso, confirmación, errores concretos y valores ingresados si hay error.
- Mostrar dos opciones independientes: «Descuenta sueldo si la falta no está justificada» y «Exige certificado al justificar». Guardar y recargar las cuatro combinaciones. Verificar que una falta no justificada descuente solo cuando corresponde (`RN-FAL-04`) y que la justificación sin certificado se rechace solo si se exige (`RN-FAL-05`). Mantener las transiciones y permisos vigentes para revisar justificaciones.
- Definir desde qué fecha surte efecto cambiar estas opciones. Decisión aprobada (ADR 0011): cada falta guarda copiados del tipo, en la misma transacción que la registra, los indicadores que le aplicaban al registrarse; las faltas nuevas usan la configuración vigente. Verificar el caso de una justificación en trámite y la invariabilidad de planillas pagadas.
- En niveles de sanción, verificar guardado de nombre, estado, peso de riesgo y vigencia; conservar protección de niveles en uso y mostrar el motivo cuando una operación se rechaza.

**Decisión registrada (ADR 0011):** la falta guarda `descuenta_sueldo` (RN-FAL-04) y `exige_certificado` (RN-FAL-05) copiados del tipo dentro de la misma transacción que la registra; todos los consumidores leen la copia de la falta. Una falta ya registrada —incluida una justificación en trámite— conserva las condiciones que le aplicaban al registrarse, las faltas nuevas toman las del tipo vigente y las planillas pagadas permanecen invariantes (ADR 0004).

**Verificación (TK-9):** prueba de regresión vista en rojo antes de corregir la causa; guardado y recarga de las cuatro combinaciones de indicadores en tipos de falta y de nombre, estado, peso de riesgo y vigencia en niveles de sanción, con la protección de niveles en uso y el motivo visible cuando una operación se rechaza; `RN-FAL-04` y `RN-FAL-05` comportándose según la condición de cada falta; permisos confirmados en pantalla, caso de uso y base (Admin y RRHH consultan y guardan; Finanzas y Jefe de unidad no pueden consultar ni guardar); documentación actualizada en el mismo cambio (glosario, entidades, DER, casos de uso e interfaz) con la decisión en el ADR 0011; `npm run check`, `npm run db:test`, integración con `rrhh_app` y recorrido de navegador como Admin y como RRHH con recarga de los datos.

### M1.3 · Precio de categoría protegido al usarlo en una planilla

**Estado:** implementado e integrado en `main` mediante [PR #16](https://github.com/estebanyofre/rrhh/pull/16) ([ticket #10](https://github.com/estebanyofre/rrhh/issues/10)).

- La regla existente `RN-CAT-07` protege cualquier precio referenciado por una línea, incluso en borrador. Tomar como `PAGADA` el estado de cierre que ya existe, a confirmar si «finalizada» incluye `ENVIADA`. Conservar la protección vigente salvo decisión explícita de cambiar qué se permite antes del cierre.
- En detalle y edición, indicar que el importe utilizado está protegido y ofrecer **Agregar nuevo precio** en la misma categoría. El precio nuevo empieza el primer día del período elegido; el anterior termina el día previo, de forma atómica y sin solapamientos. Mostrar el historial y conservar la advertencia retroactiva; confirmar si debe prohibirse iniciar vigencias dentro de períodos ya pagados.
- Aclarar si proteger el precio alcanza también al nombre u otros datos de la categoría. La propuesta mantiene separada la edición de esos datos y trata «agregar una nueva» como una nueva vigencia de precio.
- Probar en aplicación y PostgreSQL: corregir o borrar un precio protegido se rechaza; el alta del siguiente precio funciona; un fallo al guardarlo no cierra el anterior; el detalle y recibo de la planilla pagada conservan el importe original.
- **Decisiones aprobadas:** `PAGADA` significa cierre («finalizada» no incluye `ENVIADA_A_FINANZAS`, que tampoco cuenta como período pagado para la advertencia retroactiva); se conserva la protección de cualquier precio referenciado por una línea, incluso en borrador; el nombre y los demás datos de la categoría se editan por separado del precio; la advertencia retroactiva se mantiene y no se prohíbe el alta retroactiva.
- **Avance (TK-10):** el historial expone si cada precio está en uso y el detalle lo muestra como «Precio protegido» con el enlace **Agregar nuevo precio**; en la edición, el precio protegido se muestra deshabilitado con el aviso y el nombre se guarda igual por separado; la vigencia corregida se ingresa como DD/MM/AAAA (ADR 0008, mismo control que la fecha de pago). Sin cambios de esquema: la protección RN-CAT-07 vigente en PostgreSQL se conserva. Verificado con tests de componente y de detalle (rojo primero), integraciones transaccionales con rollback (precio en uso por una línea en borrador, nombre editable aparte, borrado del precio referenciado rechazado, alta fallida que no cierra la vigencia previa, nuevo precio atómico y detalle/recibo de planilla pagada con el importe original) y la consulta normal del historial como `rrhh_app`; `npm run check` en verde. `db:test` vía npx: 272 tests en verde (una primera corrida falló en archivos ajenos por interferencia transitoria con M1.2 sobre el stack compartido; al repetirla con el stack tranquilo pasó completa). Recorrido de navegador con Playwright contra el servidor de producción: login, alta de categoría, detalle con historial y edición con la fecha en DD/MM/AAAA; el aviso de precio protegido no se exhibió en el navegador porque la base local no tiene líneas que referencien un precio sembrado, y queda cubierto por los tests automatizados. Demo final en stack aislado propio (`rrhh_m13`, ya desmontado): con una fixture de precio referenciado por una planilla pagada, el navegador mostró el aviso en detalle y edición (campos deshabilitados, nombre editable, enlace **Agregar nuevo precio**), guardó el precio siguiente ingresando la fecha como DD/MM/AAAA y el historial cerró el anterior el día previo (28/02/2027 → 01/03/2027). El formulario de nuevo precio pasó al patrón DD/MM/AAAA de la edición (antes `type="month"`, dependiente del navegador). Este ticket no cambia SQL.

### M1.4 · Admin carga vacaciones de un empleado

**Estado:** implementado e integrado en `main` mediante [PR #15](https://github.com/estebanyofre/rrhh/pull/15) ([ticket #11](https://github.com/estebanyofre/rrhh/issues/11)). **Decisión confirmada por el usuario:** Admin guarda la solicitud pendiente y sigue el flujo de revisión vigente; no hay carga directamente aprobada ni histórica.

- La matriz ya incluye `vacaciones:solicitar` para Admin y RRHH; el flujo existente documenta el recorrido de RRHH. Verificar navegación, búsqueda, consulta de saldo, registro y visibilidad en revisión como Admin; corregir diferencias entre permisos de pantalla, caso de uso y base.
- Desde `/vacaciones/solicitudes`, seleccionar empleado, período vacacional y fechas, ver días corridos y saldo, y guardar dejando auditado quién hizo la carga y para qué empleado. Conservar la autogestión: un empleado solo carga para sí.
- Guardar pendiente y aplicar el flujo de revisión actual (decisión confirmada). Toda aprobación aplica las mismas validaciones de saldo (RN-VAC-08) y solapamiento (RN-VAC-09); la de cobertura llega con M3.1. La auditoría de la carga se guarda en la solicitud (`solicitada_por`/`solicitada_en`, además del `empleado_id` destinatario); las solicitudes anteriores a M1.4 quedan sin actor registrado.

## Hito 2 · Horarios, faltas y horas

### M2.1 · Configurar horarios por empleado

**Decisión aprobada ([TK-22](https://github.com/estebanyofre/rrhh/issues/22)):** las pausas son intervalos entre tramos y no cuentan como minutos programados. Un turno que cruza medianoche reparte los minutos entre las dos fechas calendario. Los feriados se cargan como excepciones explícitas al horario; su efecto en las horas pagables se define en M2.3.

- Agregar «Horario» en el legajo, accesible desde alta y edición. Definir vigencias sin solapamiento, hora de entrada y salida y uno o más tramos por día. Ofrecer edición semanal para el caso fijo, y edición del ciclo cuando haya rotación. Mostrar una vista previa por fecha para revisar antes de guardar.
- Modelar ciclos de varias semanas anclados a una fecha: una semana de mañana y otra de tarde, y sábados alternados. Permitir reglas mensuales por ocurrencia (p. ej., segundo sábado), y excepciones por fecha para agregar, cambiar o quitar una jornada puntual. No simular «un sábado al mes» con un ciclo de cuatro semanas. Validar que las reglas combinadas no dupliquen tramos; la excepción por fecha reemplaza el horario de ese día.
- Calcular minutos programados por fecha con la vigencia correspondiente y solo dentro de las fechas activas del legajo. Probar cambios a mitad de período, ciclos que cruzan mes y año, sábados alternados y mensuales, descansos o tramos partidos y excepciones. Acordar antes cómo contar pausas, feriados, turnos de madrugada y a qué fecha se atribuyen.
- No asignar un horario supuesto a los legajos existentes. Mostrar «Sin horario configurado» y preservar la carga manual de horas. Auditar cambios de horario y conservar el origen de las horas usadas en planillas pagadas.

**Avance (TK-22):** implementado con TDD en la rama `feat/TK-22-horarios-por-empleado` (ticket #22), sin integrar todavía. El cálculo puro de jornadas en minutos enteros (vigencias sin solape, ciclo anclado a la fecha de inicio, ocurrencias mensuales, excepciones que reemplazan el día, fechas activas del legajo, pausas que no cuentan y reparto de medianoche entre las dos fechas) se escribió con pruebas `RN-HOR-*` en rojo primero y vive en `src/domain/personal`. Los casos de uso verifican permiso y alcance; la persistencia usa funciones `private` transaccionales (cierre de la vigencia abierta el día previo y alta de la nueva en una sola unidad), RLS con alcance por legajo, unicidad `nulls not distinct` de reglas y exclusión de solape de vigencias, y triggers de auditoría (RN-HOR-10). «Horario» quedó accesible desde el alta (botón «Crear legajo y configurar horario» que lleva al editor del legajo creado, y enlace en el mensaje de éxito del flujo previo), desde la edición del legajo y desde la pestaña Horario; los legajos existentes siguen sin horario y con carga manual (RN-HOR-09). El editor ofrece semanas del ciclo de 1 a 26 —mismo límite del dominio y de la base—, grilla por semana, reglas mensuales por ocurrencia, excepciones por fecha y vista previa antes de guardar. Verificado con `npm run check` (462 tests), `supabase test db` (338, 21 nuevos de horarios), integración con `rrhh_app` (48, 3 nuevos) y `npm run build`. Recorrido autenticado con Playwright (Python + Edge) sobre el build de producción: alta → continuar a horario, ciclo alternado de dos semanas con tramos distintos por semana, excepción de feriado, vista previa con el reparto por fecha, guardar y recargar con ciclo, tramos y excepción persistidos, pestaña Horario del legajo y accesos desde edición y desde el alta con flujo previo; capturas registradas como evidencia. Pendiente: la demo del Hito 2 (junto con M2.2 y M2.3) y su aprobación; los cambios no están integrados a `main`.

### M2.2 · Faltas y registro de horas adicionales

- Cruzar las faltas del período con la jornada programada de cada fecha. Mostrar días de trabajo afectados y minutos de falta, separados de los minutos o días que tienen efecto en el sueldo. Una fecha sin jornada no produce horas faltadas. Mostrar el tramo correspondiente si la falta cruza el límite mensual. El modelo vigente define faltas de días completos: confirmar si se agregan faltas parciales, tardanzas y salidas anticipadas o se registran inicialmente como correcciones de horas.
- Integrar la decisión de descuento de Disciplina y distinguir la falta horaria del descuento por día en categoría mensual. Hoy la categoría mensual descuenta sobre una base de días (`RN-LIQ-11`) y la categoría horaria calcula sobre horas declaradas (`RN-LIQ-10`). Validar qué base se emplea en cada caso y cuáles son las horas pagables cuando una falta no descuenta, es justificada o sigue pendiente.
- Crear carga de horas adicionales por empleado y fecha, con cantidad o tramo, motivo y auditoría. Definir quién las carga o aprueba y cuándo entran en la planilla, si la categoría mensual también tiene efecto monetario y si se pagan a valor normal o con recargo. La carga y la visualización se pueden entregar antes de aprobar una fórmula de pago.
- Probar que no se resta dos veces una falta ni se suman dos veces las horas adicionales por reintento, solapamiento o recálculo. Verificar permisos y qué cambia al justificar o borrar una falta y al devolver una planilla a borrador.

### M2.3 · Horas trabajadas: cálculo propuesto y corrección

- Rediseñar `/liquidacion/horas` con período y buscador, resumen por empleado y detalle diario. Mostrar por separado horas programadas, afectadas por faltas, adicionales, propuestas y finalmente confirmadas, con el estado de cada carga. Identificar el cálculo como estimación basada en horario y datos registrados; sin fichadas, no acredita asistencia real.
- Generar la propuesta con horario, fechas activas, faltas y horas adicionales, usando las reglas aprobadas. Definir cómo se muestran las vacaciones aprobadas y los feriados y qué efecto tienen en horas pagables. Mantener la carga manual existente para empleados sin horario y marcar su origen.
- Permitir correcciones autorizadas con motivo y auditoría; mostrar total propuesto y corrección por separado. El recálculo conserva una corrección explícita y avisa si cambiaron sus datos de origen. Probar que un recálculo no sobrescribe cargas anteriores sin confirmación, que cero horas confirmadas se distingue de una carga pendiente y que una planilla pagada conserva las horas y su desglose.
- Calcular duraciones con minutos enteros y definir cómo convertir y redondear al guardar o liquidar respecto de la precisión vigente. Revisar si corresponde adaptar la tasa de ausentismo y los días trabajados usados para saldos de vacaciones parciales. Cada cambio requiere su propia regla aprobada, pruebas y una fecha de aplicación.

## Hito 3 · Cobertura de vacaciones

### M3.1 · Incompatibilidades configurables

- Agregar «Cobertura» en la configuración de vacaciones. Propuesta: grupos de empleados que cubren una misma función, con mínimo de personas disponibles o máximo de vacaciones simultáneas. Ejemplo: grupo «Gomeros», dos personas, al menos una disponible. No inferir la función a partir de la categoría, que en este sistema representa remuneración. Confirmar si la pertenencia será manual o si hace falta un catálogo de funciones.
- Mostrar conflictos al elegir las fechas y volver a verificar al aprobar. Propuesta: las pendientes generan advertencia y las aprobadas cuentan para el límite; bloquear una aprobación que deja al grupo sin cobertura. Confirmar si se desea solo advertir, si se permite una excepción con permiso y motivo y si el cálculo se hace por día corrido o por jornada programada. Acordar si también cuentan otras ausencias.
- Aplicar la validación a solicitudes propias y cargadas por Admin. Resolver cobertura y saldo dentro de la misma transacción, serializando decisiones sobre grupos compartidos para evitar aprobar dos solicitudes incompatibles a la vez. El mensaje indica fechas y grupo sin revelar datos de empleados fuera de alcance.
- Probar fechas inclusivas, grupos compartidos, dos aprobaciones simultáneas, cancelación que devuelve cobertura y un cambio de composición con vacaciones ya aprobadas. Definir cómo reportar conflictos preexistentes al activar una regla.

## Hito 4 · Conceptos, tasas y presentismo

### M4.1 · Alta de conceptos y aplicación en bruto o neto

- Rediseñar `/liquidacion/conceptos` con listado, búsqueda y filtros por tipo, aplicación y estado. Cada fila muestra código, nombre, tipo, aplicación y valor vigente; un detalle muestra vigencias y ofrece **Nueva tasa**. Incluir **Nuevo concepto** con validación, confirmación y errores junto a los campos.
- Permitir alta de conceptos desde la interfaz con código único, nombre, tipo, sentido (suma o resta cuando corresponda), aplicación y vigencia. Acordar qué tipos nuevos se permiten, si admiten importe fijo o tasa y cómo se asignan a empleados o líneas. Un alta en el catálogo no aplica el concepto automáticamente a todos sin una regla aprobada.
- Distinguir **etapa de aplicación** (modifica remuneración bruta antes de los cálculos o ajusta el neto a pagar después) de **base para calcular una tasa**. Acordar si el pedido «al neto o al bruto» también necesita elegir base porcentual y precisar la fórmula, el orden y cómo se evita un porcentaje sobre un neto que se incluye a sí mismo. Confirmar el tratamiento para la parte en relación de dependencia y monotributista, y el efecto en aportes, contribuciones y costo laboral. Preservar la semántica de los aportes y contribuciones actuales.
- Validar en planilla, exportación y recibo conceptos que suman y restan, bruto y neto, relaciones mixtas, redondeo y vigencias. Congelar valor y regla usada en la línea pagada, sin modificar tasas históricas.

### M4.2 · Presentismo configurable por categoría, con decisión manual

- Agregar configuración por categoría y vigencia: importe fijo o porcentaje, base si es porcentual y tratamiento cuando hay faltas (pérdida total o prorrateo). Mostrar un ejemplo de cálculo antes de guardar.
- Acordar cuáles faltas afectan el presentismo: justificada, sin justificar, pendiente, parcial y la que no descuenta sueldo; qué ocurre con vacaciones, feriados, ingresos, bajas y cambios de categoría dentro del mes. Si hay prorrateo, definir si usa días programados o minutos, y el tratamiento cuando no se programaron jornadas. Distinguir monto completo, reducción y monto sugerido.
- En el borrador mensual de la planilla, mostrar la propuesta por empleado con regla, faltas computadas, importe resultante y estado. El usuario autorizado elige **Aplicar** o **Descartar**. Ninguna propuesta pendiente se suma por sí sola. Permitir revertir la decisión mientras esté en borrador y auditar quién decidió, cuándo y, si corresponde, el motivo.
- Acordar quién decide, si una propuesta pendiente bloquea el envío y qué cambios de importe o elegibilidad obligan a decidir de nuevo. Propuesta: mantener una decisión al recalcular si sus datos relevantes no cambiaron y volver a pendiente con un aviso si cambia la propuesta. Probar reintentos sin duplicar importes, devolución a borrador y que la decisión aprobada figure en los totales, exportación y recibo de acuerdo con la regla bruto/neto.

## Hito 5 · Validación integral y puesta en uso

### M5.1 · Datos existentes y período piloto

- Incorporar cambios mediante migraciones incrementales y preservando los legajos, precios, tasas, faltas, solicitudes, cargas manuales y planillas previos. Probar sobre una copia de prueba que incluya un borrador, una planilla enviada y una pagada. Definir desde qué período se usan las reglas nuevas, cómo se tratan borradores previos y cómo se registran correcciones a un mes pagado mediante el flujo vigente de ajustes.
- Ejecutar un período piloto con RRHH y Finanzas: horario fijo, horarios rotativos, sábados alternos y mensuales, vacaciones incompatibles, faltas justificadas y no justificadas, adicional, corrección manual, concepto bruto, concepto neto y dos decisiones distintas de presentismo. Conciliar horas, neto a pagar, contribuciones y costo laboral con el cálculo aprobado, y verificar la coincidencia entre la planilla, el Excel y el recibo.
- Revisar permisos de Admin, RRHH, Finanzas, Jefe de unidad y Empleado. Verificar teclado, lector de pantalla y móvil en los formularios renovados. Publicar las migraciones y las reglas de liquidación aprobadas solo después de validar el piloto.

## Decisiones pendientes y documentación a actualizar

| Antes de implementar | Confirmar |
|---|---|
| M1.2 | Resuelto en el ticket #9 (ADR 0011): la falta conserva los indicadores del tipo vigentes al registrarse —descuento sin justificación (RN-FAL-04) y exigencia de certificado (RN-FAL-05)—, copiados en la misma transacción; las faltas nuevas usan la configuración vigente y las planillas pagadas no cambian. |
| M1.3 | Resuelto en TK-10: `PAGADA` es el cierre, se protege cualquier precio referenciado, el nombre se edita por separado y la advertencia retroactiva se mantiene sin bloquear el alta. |
| M1.4 | Resuelto en el ticket #11: Admin registra una solicitud **pendiente** y sigue el flujo de revisión vigente (sin carga directamente aprobada ni histórica); la carga audita quién la hizo y para qué empleado. |
| M3.1 | Quién configura cobertura; advertir, bloquear o permitir excepción; qué ausencias y qué fechas cuentan. |
| M2.1 | Resuelto en TK-22: pausas entre tramos, madrugada repartida por fecha calendario y feriados como excepciones explícitas al horario. |
| M2.2–M2.3 | Faltas completas o parciales; fórmula mensual y horaria, pago de faltas sin descuento, redondeo y tratamiento de horas adicionales, vacaciones y feriados en horas pagables. |
| M4.1 | Tipos de concepto, alcance, vigencia, base, etapa, orden y efecto sobre las partes de pago. |
| M4.2 | Reglas de elegibilidad y prorrateo por categoría, base porcentual, quién decide y qué hacer con propuestas pendientes al enviar. |

Al aprobar estas decisiones, actualizar el [glosario](../GLOSSARY.md) (horario, horas, falta, concepto, presentismo y solicitud de vacaciones), la [arquitectura](01-arquitectura.md) (alcance y cálculo), el [diseño de entidades](02-diseno-entidades.md) (reglas), el [DER](03-der.md) (datos y restricciones), los [casos de uso](04-uml.md) (permisos y estados) y el [diseño de interfaz](05-diseno-de-interfaz.md) (pantallas). Revisar los ADR 0003, 0004, 0005, 0007 y 0008; registrar en un ADR las decisiones que cambien la arquitectura o las protecciones del historial.

Cada ticket sigue TDD: test `RN-*` o `UC-*` primero y visto fallar; luego dominio puro, aplicación, persistencia y recorrido de pantalla según corresponda. Verificar permisos antes de acceder a datos, alcance y RLS con `rrhh_app`, auditoría, transacciones ante fallos y concurrencia. Usar `npm run check`, integración local, `npm run db:test`, build y Playwright para los recorridos críticos. Mantener fechas `DD/MM/YYYY` en pantalla e ISO en dominio, importes en centavos y tasas en milésimas de punto.
