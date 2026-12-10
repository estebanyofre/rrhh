---
status: accepted
---

# Planilla inmutable desde el cierre

Cuando Finanzas confirma el pago, la planilla pasa a `PAGADA` y deja de modificarse, incluso para corregir errores. Toda corrección es un ajuste manual en el período siguiente. Es la única forma de que el historial de pagos de un empleado, que es la fuente de los recibos y de los indicadores de sueldos, no cambie retroactivamente.

## Considered options

- **Reabrir la planilla pagada.** Descartado: los indicadores de meses anteriores cambiarían sin dejar rastro, y un recibo ya entregado dejaría de coincidir con la base.
- **Solo sobre la aplicación.** Descartado como única barrera: un caso de uso con un error podría reabrir una planilla.

## Consequences

- Triggers en `planillas`, `lineas_planilla` y `lineas_conceptos` rechazan cualquier cambio sobre una planilla pagada.
- Las líneas solo se escriben mientras la planilla está en `BORRADOR`. Enviada a Finanzas, la planilla es de solo lectura.
- El sistema necesita ajustes manuales (`BONIFICACION` y `DESCUENTO`) desde la primera versión. No son un extra.
