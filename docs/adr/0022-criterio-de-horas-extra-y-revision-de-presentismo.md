# ADR 0022: Criterio de horas extra por categoría y revisión de presentismo

- Estado: aceptado (TK-67, issue #67)
- Fecha: 2026-12-12

## Contexto

El sistema registraba horas adicionales y estimaba recargos por fecha y franja (RN-LIQ-26), pero no clasificaba el excedente como hora extra ni lo liquidaba como rubro separado: toda hora adicional tomaba su recargo sin distinguir si ya estaba remunerada en la jornada normal. Tampoco había un criterio configurable por categoría para decidir desde cuándo un minuto trabajado es extra.

El presentismo (M4.2, TK-27) tenía una sola regla fija: la falta injustificada eliminaba el premio y las justificadas o pendientes lo prorrateaban por días. Esa regla no permite elegir otro efecto ante las faltas, trata a la pendiente como reducción automática, y esconde la decisión dentro del desglose de la línea, sin una acción explícita para pagar el premio íntegro cuando la propuesta se redujo.

## Decisión

**Horas extra.** Cada categoría y vigencia tiene **un solo criterio**: diario o mensual, excluyentes entre sí, con su umbral en minutos editable e historial (ADR 0003). Solo computa **trabajo efectivo**: los minutos pagables no trabajados (vacaciones aprobadas, feriados sin jornada, faltas) no cuentan para ningún umbral. El excedente se atribuye **cronológicamente** desde que se cruza el límite, y cada minuto excedente conserva el recargo de su fecha y franja (RN-LIQ-26). El criterio diario exige **detalle por día** (y franja): con solo un total mensual no se puede saber qué minutos de cada día excedieron el límite diario. El valor hora de una categoría **horaria** es su precio por hora; el de una **mensual** es el básico dividido por un **divisor configurable propio de la categoría, independiente del umbral**. Las extra confirmadas se pagan en la planilla como detalle separado por recargo —horas, valor base, recargo e importe—, sin pagar dos veces minutos ya remunerados, y la planilla pagada conserva ese cálculo (ADR 0004). La regla completa está en RN-LIQ-42 a RN-LIQ-46 de `docs/02-diseno-entidades.md`; el detalle físico de esa liquidación se fija en la migración de su ticket de integración, sin alterar estas decisiones.

**Presentismo.** Las vigencias **nuevas** rigen con el criterio confirmado: ante una falta injustificada computa el efecto elegido al configurar (pérdida total, o prorrateo por días o por horas, restando en este último también las tardanzas y salidas anticipadas **confirmadas**); la justificada **no reduce**; la pendiente **no resta sola** y genera revisión manual. Las vigencias guardadas antes de TK-67 conservan el criterio anterior sin cambiar de comportamiento hasta que se programe una vigencia nueva. Cuando la propuesta reduce el premio, hay faltas pendientes o un recálculo la devolvió a pendiente, la fila de la planilla muestra **Revisar presentismo** sin abrir el desglose, y la persona autorizada resuelve en el borrador aplicando la reducción o rechazándola y pagando el premio íntegro, con auditoría; mientras quede una revisión obligatoria pendiente, el envío a Finanzas no procede (RN-LIQ-38 a RN-LIQ-41, según se reescriben en TK-67).

## Alternativas descartadas

- **Hacer coexistir los criterios diario y mensual en la misma categoría.** Descartada: un mismo minuto podría clasificarse dos veces y obligaría a resolver precedencias entre umbrales, cuando cada categoría necesita una sola regla de pago legible.
- **Computar el umbral mensual sobre las horas pagables, incluidas vacaciones y feriados.** Descartada por decisión confirmada: pagaría un recargo de hora extra sobre tiempo no trabajado y mezclaría el pago de licencias con el de trabajo efectivo.
- **Repartir el excedente mensual con un recargo promedio o proporcional.** Descartada: el recargo es por fecha y franja (RN-LIQ-26); la atribución cronológica desde el cruce del límite es trazable minuto a minuto y auditable en el detalle diario.
- **Mantener la regla única anterior de presentismo.** Descartada: no permite elegir pérdida total o prorrateo por días u horas, reduce automáticamente ante una falta pendiente sin revisión, y no ofrece pagar el premio íntegro cuando la reducción no corresponde.

## Consecuencias

- La configuración de horas extra vive en **Personal → Categorías**, con vigencia e historial como el precio de categoría (UC-73, permiso `categorias:administrar`); el divisor solo existe en categorías de modalidad mensual.
- La clasificación normal/extra se muestra en **Horas trabajadas** (UC-29) y su liquidación en la generación de planilla (UC-74), reutilizando los recargos vigentes de UC-43 y el flujo de confirmación/corrección de horas; la propuesta sigue siendo una estimación sin fichadas.
- El presentismo se configura además desde el detalle de la categoría (UC-45, mismo permiso vigente `conceptos:administrar`), y su revisión se resuelve en la fila de la planilla (UC-46), sin cambiar los permisos vigentes.
- Una vigencia nueva de presentismo no reescribe las anteriores: cada propuesta guarda la regla usada (criterio, efecto y prorrateo), y la planilla pagada conserva importe y decisión.
