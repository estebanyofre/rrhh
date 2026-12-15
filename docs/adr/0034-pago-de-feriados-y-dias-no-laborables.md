# ADR 0034: Pago de feriados nacionales y días no laborables

- Estado: aceptado (TK-103, issue #103)
- Fecha: 2026-12-15

## Contexto

TK-68 (ADR 0023) dejó el calendario por empresa y la confirmación de tramos efectivamente trabajados en un feriado nacional (UC-75/UC-76), pero sin ningún importe en la planilla: «antes de automatizar importes, se deben validar las bases por modalidad, los convenios aplicables, el criterio de jornada mixta y la combinación con horas extra». El registro no decía cuánto se paga por trabajar un feriado, por no trabajarlo en modalidad horaria, ni por un día no laborable, y el porcentaje no era configurable.

## Decisión

**Porcentajes configurables (UC-101, RN-LIQ-51).** Cada empresa configura un porcentaje por caso y vigencia, en milésimas de punto (100 % = 100000), con rango 0..200000, sin solapamientos, con motivo y auditoría, permiso `conceptos:administrar` —el mismo de los recargos de horas de UC-43— y advertencia de validación del contador. Casos: `FERIADO_TRABAJADO`, `FERIADO_NO_TRABAJADO`, `NO_LABORABLE_TRABAJADO` y `NO_LABORABLE_NO_TRABAJADO`. Valores iniciales sembrados para cada empresa existente y para las nuevas (trigger al crear la empresa, como los recargos): 100 %, 100 %, 0 % y 100 % respectivamente, vigentes desde 2020-01-01 para que la resolución en la fecha del día especial cubra también períodos anteriores al alta.

**Feriado nacional trabajado (RN-LIQ-52).** Solo se paga el adicional: valor hora × horas confirmadas atribuidas a la fecha × porcentaje vigente en la fecha. La atribución recorta el tramo en medianoche (`segmentosDeTramoEfectivo` de TK-68): la parte posterior a las 24:00 no es del feriado, y si el día siguiente también es feriado nacional rige su propia confirmación. El valor hora sigue RN-LIQ-45: precio por hora en modalidad horaria; básico ÷ divisor propio de la categoría en mensual. Sin divisor configurado, ese adicional no se calcula y la línea queda con la advertencia `FER-PAGO-SIN-DIVISOR`: nunca se inventa un divisor. Los minutos confirmados no cobran además el recargo FERIADO como horas extra ni como adicionales (RN-LIQ-54): la generación los excluye del trabajo efectivo de horas extra, con la misma garantía que la vista nocturna de TK-68 ya aplicaba a su serie efectiva.

**Feriado nacional no trabajado (RN-LIQ-53).** Sin confirmación con tramos o confirmada sin trabajo, el empleado de modalidad **horaria** cobra las horas que tenía programadas ese día según su horario —jornada semanal/mensual sin la excepción de feriado— × precio por hora × porcentaje del caso. Al mensual no se le agrega nada (ya está en el sueldo) ni se le descuenta.

**Día no laborable (RN-LIQ-54).** Nueva columna `calendario_empresa.paga_si_no_trabaja boolean not null default false`, con check que solo admite `true` si el tipo es `DIA_NO_LABORABLE`; la decide RRHH al cargar o corregir el día (UC-75 extendido, también en las funciones MCP del calendario manteniendo la compatibilidad de las firmas anteriores). La confirmación de tramos de UC-76 se extiende a los días no laborables (RN-LIQ-48 actualizado). Trabajado: solo el adicional al porcentaje del caso (el inicial es 0 %, así que no genera detalle). No trabajado y con marca: la modalidad horaria cobra lo programado × precio × porcentaje; sin marca no cobra. Al mensual nunca se le descuenta.

**Planilla (RN-LIQ-55).** Al generar o recalcular el borrador, el pago entra como detalle separado por caso (horas, valor hora base, porcentaje aplicado e importe), congelado en la línea (RN-LIQ-21) con el mismo patrón que las horas extra de TK-67 —conceptos fijos de etapa BRUTO bajo códigos `__<CASO>__`— y suma al bruto. El redondeo es half-up a centavos una vez por rubro (RN-LIQ-18), sin redondear dos veces el valor hora mensual. Recalcular no duplica y la planilla pagada es inmutable (RN-LIQ-25).

**Importación anual de feriados (UC-102).** Caso de uso con permiso `feriados:administrar`: previsualizar consulta un puerto `FuenteFeriados` (adaptador HTTP contra `https://api.argentinadatos.com/v1/feriados/{anio}`, URL base configurable por `FERIADOS_API_URL`, con timeout y validación del JSON; `inamovible`/`trasladable` → feriado nacional, `puente` → día no laborable, otro tipo se ignora con aviso) y marca las fechas ya cargadas; confirmar guarda solo las fechas seleccionadas que no existen, en una transacción auditada. Si la fuente falla, el error de dominio es `FER-IMPORTACION-NO-DISPONIBLE`.

La regla completa está en RN-LIQ-51 a RN-LIQ-55 de `docs/02-diseno-entidades.md`. Referencia del régimen general: LCT arts. 166 a 168 (feriado nacional trabajado: remuneración normal más una suma igual; no laborable trabajado sin ese adicional, salvo pacto o convenio).

## Alternativas descartadas

- **Un porcentaje único «de feriado».** Descartada por decisión del dueño: trabajar, no trabajar y el día no laborable tienen tratamientos distintos (arts. 166 a 168) y el convenio puede moverlos por separado.
- **Pagar el importe completo del feriado trabajado también en modalidad horaria.** Descartada: la base ya está en la carga de horas/sueldo; pagarla de nuevo duplicaría. Solo el adicional entra como rubro nuevo.
- **Derivar el valor hora mensual de un divisor fijo.** Descartada: el divisor es propio de cada categoría (RN-LIQ-42/45); sin configuración la línea avisa en vez de estimar.
- **Marcar el pago del día no laborable como excepción de horario.** Descartada: la marca es del calendario de la empresa (es de todos los legajos), no de la jornada de cada empleado; la excepción de horario sigue decidiendo la jornada programada.

## Consecuencias

- El pendiente de importes del ADR 0023 queda resuelto por esta decisión; su estado se actualiza en el mismo cambio.
- La configuración vive con los demás porcentajes (UC-101, `conceptos:administrar`); los valores iniciales deben validarlos el contador y cada convenio aplicable antes del primer cierre con feriados.
- UC-75 gana la marca de pago y UC-76 alcanza a los días no laborables; las funciones MCP del calendario se recrean con la marca manteniendo su operación e idempotencia.
- Sin fichadas, el trabajo en un día especial sigue acreditándose solo por la confirmación de UC-76, nunca por el horario previsto.
- **La propuesta de UC-29 no paga la jornada normal de un día del calendario (ronda 2 de TK-103, RN-LIQ-27):** sin esto, una horaria con horario sin excepción cobraba en la propuesta sus horas programadas del feriado **y** el rubro de feriado no trabajado —doble pago—. Ahora esa fecha vale en la propuesta solo los tramos confirmados (o 0), con el calendario por encima de vacaciones y faltas. En consecuencia, los días no laborables en que la empresa trabaja requieren confirmar tramos por empleado; la interfaz ofrecerá la confirmación masiva de la jornada programada (caso de uso ya disponible en aplicación en esta ronda: una transacción, con salteos informados y `reemplazar` opcional), que construye la pantalla de la ronda de UI.
