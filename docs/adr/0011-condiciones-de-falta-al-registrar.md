---
status: accepted
---

# Las condiciones de la falta se guardan al registrarla

Cuando cambia un tipo de falta, sus dos indicadores —si descuenta sueldo sin justificación (RN-FAL-04) y si exige certificado al justificar (RN-FAL-05)— no deben reescribir la historia de las faltas ya registradas. Una falta en revisión, una justificación en trámite o un borrador de planilla ya generado conservan las condiciones que aplicaban al registrarse; las faltas nuevas toman las del tipo vigente en ese momento. Las planillas pagadas quedan además protegidas por su copia congelada (ADR 0004).

## Decisión

La falta guarda `descuenta_sueldo` y `exige_certificado` copiados del tipo dentro de la misma transacción que la registra (`private.registrar_falta` lee el tipo con `FOR SHARE` y copia ambos valores en el `INSERT`). Todos los consumidores leen la copia de la falta: la generación de la planilla y los indicadores cuentan días que descuentan desde `faltas.descuenta_sueldo`, y la presentación de la justificación exige certificado según `faltas.exige_certificado`. La migración que agrega las columnas rellena las faltas existentes con los valores del tipo vigentes al migrar. Editar el catálogo sigue pisando la fila del tipo (UC-16), porque ya nada histórico depende de ese valor vivo.

## Considered options

- **Leer siempre el tipo vigente.** Descartado: un cambio de catálogo alteraba retroactivamente faltas en trámite, borradores y la exigencia de certificados de justificaciones ya iniciadas.
- **Vigencias del tipo de falta (filas desde–hasta por versión).** Descartada por complejidad: la falta igual necesitaría saber qué versión le aplicaba, así que agregaría tablas y cruces sin más garantías que copiar los valores en la falta.
- **Fecha de efecto en el tipo.** Descartada: solo distingue antes/después de un único cambio; ante dos cambios seguidos no se puede reconstruir qué le aplicaba a cada falta intermedia.

## Consequences

- Se puede corregir un tipo en cualquier momento: el efecto es hacia adelante, sobre faltas nuevas, y queda trazable en cada falta.
- Toda inserción de faltas debe copiar las condiciones del tipo en ese momento. La vía normal es `private.registrar_falta`; los inserts directos (tests, cargas) tienen que fijarlas explícitamente o quedan en `false`.
- La pantalla de configuración edita el catálogo en línea, por registro, como excepción al patrón de pantalla propia del ADR 0007: son catálogos cortos, sin detalle navegable ni baja.
