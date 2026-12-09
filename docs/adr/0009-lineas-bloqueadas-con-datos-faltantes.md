---
status: accepted
---

# Líneas bloqueadas con categoría o precio faltante

RN-LIQ-19 exige mostrar una línea bloqueada cuando falta la categoría o el precio del empleado. El DER exigía esos datos en todas las líneas, lo que impedía conservar el motivo del bloqueo.

Se permite que los campos congelados de categoría o precio que no se conozcan sean `NULL` en una línea `BLOQUEADA`. Las líneas sin bloqueo deben tener completos esos datos. Al corregir los datos de origen se regenera la planilla en borrador; no se inventan una categoría ni un precio de reemplazo.

Si falta categoría, precio u horas y por ello no se puede calcular la línea, los importes calculados que no se conocen también se guardan como `NULL`, no como cero. Los ajustes manuales conocidos se conservan. Después de corregir los datos, la regeneración completa los importes.

Se descartó omitir la línea porque ocultaría al empleado y el motivo por el que la planilla no puede enviarse. Esta decisión no modifica la inmutabilidad de las planillas pagadas.
