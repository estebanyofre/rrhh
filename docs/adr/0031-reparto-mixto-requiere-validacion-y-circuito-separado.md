# ADR 0031 · El reparto con parte monotributista exige validación registrada; los servicios genuinos van por circuito separado

**Estado:** aceptado por el dueño en TK-75 (decisiones explícitas del 2026-12-14).

## Contexto

Toda empresa nacía con tres formas de pago sembradas por el sistema, entre ellas `MIXTO_50_50`: el mismo sueldo dividido entre relación de dependencia y monotributo, sin ningún requisito. Esa comodidad es riesgosa: si el trabajo es dependiente (arts. 14 y 21–23 LCT: hay contrato de trabajo cuando concurren los presupuestos de subordinación, y los servicios se presumen dependientes), la parte monotributista simula un servicio inexistente y evade aportes. El sistema no puede decidir por sí solo si un monotributista es un servicio genuino o un sueldo disfrazado: eso lo valida RRHH con el estudio contable.

## Decisión

- **Sin validación no hay línea nueva con parte monotributista** (RN-MIX-02). La validación es un registro por legajo con vigencia, fuente obligatoria del estudio y validación registrada por RRHH/ADMIN (RN-MIX-01, UC-92). La generación de planillas la consulta al inicio del período y bloquea indicando los legajos dudosos. La dependencia pura (100 % RD) nunca la exige.
- **Circuito separado para servicios genuinos** (RN-MIX-03, UC-93): el pago de un servicio independiente validado se registra aparte de la planilla de sueldos, con fecha, importe en centavos y comprobante (tipo y número), sin aportes ni contribuciones. Finanzas lo consulta con `servicios:leer`; el alta es de RRHH/ADMIN con `servicios:registrar`. Sin validación vigente en la fecha del pago, el registro se rechaza.
- **Caso dudoso visible, no reclasificado** (RN-MIX-04/05): el legajo con forma mixta/monotributista sin validar muestra la advertencia (forma, porcentaje, estado). Las líneas históricas conservan sus porcentajes congelados: nada se reescribe ni se reclasifica automáticamente.

## Opciones consideradas

- **Dejar el mixto como estaba.** Descartada por el dueño: el sistema no debe ofrecer el 50/50 como opción neutra sin ningún respaldo.
- **Advertir y permitir.** Descartada por el dueño a favor de bloquear: la advertencia sola ya existía como práctica y no resolvía el riesgo.
- **Validación solo de RRHH sin fuente.** Descartada: el patrón de TK-70 exige fuente registrada (del estudio) con responsable nominal.
- **Sacar al monotributista 100 % de la planilla sin validación previa del circuito.** Descartada en esta pasada: el circuito separado exige validación en su fecha, y la línea 100 % monotributista queda sujeta a la misma RN-MIX-02 que la mixta.

## Consecuencias

- RN-MIX-01 a 05 y UC-92/93 en `docs/02`/`docs/04`; tablas y funciones en `docs/03`.
- Las empresas existentes conservan sus formas sembradas y sus líneas históricas intactas; lo que cambia es la generación nueva sin validar.
- Queda fuera: la reclasificación retroactiva de legajos (decisión laboral caso por caso, fuera del sistema), la emisión de comprobantes (los registra quien factura) y cualquier automatismo que infiera la naturaleza del vínculo (prohibido por RN-MIX-05).
