# ADR 0033 · Vínculos con antigüedad reconocida sin sustituir la fecha de ingreso

**Estado:** aceptado por el dueño en TK-77, sobre el texto actualizado de la LCT (arts. 18, 52, 80 y 92 bis).

## Contexto

El legajo guardaba una sola `fecha_ingreso` y una `fecha_egreso`: un reingreso no tenía representación (el DNI/CUIT único por empresa impedía crear otro legajo) y la antigüedad anterior se perdía o se falseaba corriendo la fecha de ingreso. Tampoco había registro de la registración ante ARCA, del fin del período de prueba ni de la entrega de certificados del egreso.

## Decisión

- **Historial de vínculos, no fechas pisadas.** Cada alta abre un vínculo; la baja lo cierra en el egreso y el reingreso abre el siguiente sobre el mismo legajo (RN-LEG-01/04). La fecha de ingreso vigente es la del vínculo actual; la antigüedad anterior se calcula aparte.
- **Antigüedad reconocida con el límite del art. 18.** Se suman los días efectivamente trabajados en vínculos cerrados solo si el reingreso ocurre dentro de los 2 años del último cese; vencido ese plazo, no computan. El límite se calcula con meses calendario (no con días fijos) y queda en el dominio, testeado a ambos lados.
- **Período de prueba sin repetir** (art. 92 bis). El alta fija el fin a los 6 meses base (ampliable por convenio, carga de RRHH/estudio); el reingreso no abre otro período, porque la ley lo da por renunciado de pleno derecho si el empleador ya lo usó con ese trabajador.
- **Registración visible** (art. 52): el alta nace `PENDIENTE` y RRHH guarda la constancia de ARCA (`REGISTRADA` con número y fecha). Nada se marca registrado sin constancia.
- **Certificados con plazo y evidencia** (art. 80): la entrega se registra con tipo, canal (sede, digital fehaciente o sitio de ARCA), fecha y evidencia opcional; el vencimiento a 45 días hábiles se computa en dominio y SQL. Entregar certificados a un egresado no reactiva su membresía ni permisos operativos.

## Opciones consideradas

- **Crear un legajo nuevo por reingreso.** Descartada: viola la unicidad por empresa (RN-EMP-02) y parte la historia de la persona.
- **Conservar la fecha de ingreso original al reingresar.** Descartada: falsea el inicio del vínculo vigente y cuenta el hueco entre vínculos como servicio, que el art. 18 no computa.
- **Antigüedad siempre computada sin límite de 2 años.** Descartada: el texto vigente del art. 18 fija el corte expreso.

## Consecuencias

- RN-LEG-01 a 06 y UC-97 a 100 en `docs/02`/`docs/04`; tablas y funciones en `docs/03`.
- La escala de vacaciones sigue tomando la fecha de ingreso vigente: la antigüedad reconocida se muestra en el legajo y su uso en escalas es una evolución futura con el estudio, no de esta pasada.
- Queda fuera: la registración automática ante ARCA (el sistema registra la constancia que RRHH obtiene), los recordatorios push al trabajador y la reactivación de la cuenta del egresado (circuito de usuarios vigente).
