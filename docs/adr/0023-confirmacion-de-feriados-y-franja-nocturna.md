# ADR 0023 · Confirmación de feriados y franja nocturna por categoría

**Estado:** aceptado para el registro y la clasificación (TK-68); el pendiente de importes de feriados y días no laborables lo resuelve el [ADR 0034](0034-pago-de-feriados-y-dias-no-laborables.md) (TK-103).

## Contexto

El horario de un legajo describe una jornada prevista. Las excepciones de horario pueden quitar o modificar una jornada, pero no identifican por sí solas los feriados de la empresa ni acreditan trabajo. Además, el recargo por horas suplementarias de TK-67 se calcula sobre el excedente del umbral; el adicional de feriado trabajado no depende de que se supere ese umbral.

## Decisión

- Usar un calendario por empresa, con una sola clasificación por fecha. Distinguir feriados nacionales de días no laborables.
- Registrar la confirmación de feriado por legajo y fecha, con tramos, motivo y auditoría. No cargar automáticamente una confirmación desde el horario. Una confirmación sin tramos expresa que no se trabajó.
- Guardar la franja nocturna por categoría y vigencia. Sin configuración rige la franja general de 21:00–06:00; una configuración puede ampliar la cobertura. Clasificar el turno completo y repartir sus tramos por fecha calendario para atribuir correctamente el trabajo cuando cruza medianoche.

## Consecuencias

La planilla puede identificar los tramos confirmados independientemente de lo previsto. Antes de automatizar importes, se debían validar las bases por modalidad, los convenios aplicables, el criterio de jornada mixta y la combinación con horas extra: ese pendiente de importes lo resuelve el [ADR 0034](0034-pago-de-feriados-y-dias-no-laborables.md) (RN-LIQ-51 a RN-LIQ-55, TK-103), que fija los porcentajes por caso, el valor hora por modalidad y la garantía de no doble pago con el recargo de horas extra. Quedan pendientes el criterio de jornada mixta de RN-LIQ-50 y la validación de los convenios aplicables. El [texto oficial de la LCT](https://www.argentina.gob.ar/normativa/nacional/ley-20744-25552/actualizacion), arts. 166 a 169 y 200 a 201, es la referencia del régimen general.
