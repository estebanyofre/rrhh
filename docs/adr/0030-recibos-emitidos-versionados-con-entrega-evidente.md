# ADR 0030 · Recibos emitidos y versionados desde la línea pagada, con evidencia de entrega

**Estado:** aceptado por el dueño en TK-74.

## Contexto

El recibo de haberes se generaba al vuelo en cada descarga desde la línea pagada (UC-38): no había un documento exacto identificable, faltaban datos del art. 138 (empleador, CUITs, fecha de ingreso) y no quedaba evidencia de que el trabajador lo hubiera recibido. La planilla pagada es inmutable (ADR 0003), así que el recibo no puede depender de datos vivos ni reescribirse.

## Decisión

- **Emisión como acto explícito de RRHH/ADMIN** (`recibos:emitir`, UC-90). Emitir congela el snapshot JSON completo del recibo (art. 138) con su huella SHA-256 y una versión por línea. Reemitir sin cambios devuelve la misma versión (`repetida`); si el contenido cambió —por ejemplo, se completó el CUIT de la empresa— crea la versión siguiente. Nada de esto toca la planilla pagada.
- **Contenido validado o no se emite** (RN-REC-01): empleador y CUIT, trabajador y CUIT/CUIL, legajo, categoría, fecha de pago y neto. La validación vive en el dominio, en la función SQL de emisión y antes de imprimir el PDF.
- **Entrega evidenciada una vez por medio** (RN-REC-03, UC-91): la descarga web registra `WEB`/`LECTURA_WEB` con lectura al primer uso; RRHH registra `CORREO` o `PAPEL` con modalidad `SIN_FIRMA`/`ESCRITA` e incidencia opcional. La unicidad por (recibo, empleado, medio) hace el reintento idempotente. Abrir y descargar no exige firma previa.
- **El PDF se genera desde la vista con el snapshot vigente**: los datos de empleador/trabajador de la versión emitida prevalecen sobre los vivos, para que el documento entregado sea exactamente el emitido.
- **Exempleado con acceso acotado** (RN-REC-04): el legajo desvinculado conserva la lectura de sus líneas pagadas mientras la cuenta siga activa, aunque la membresía ya no esté activa. Cualquier línea ajena devuelve ausencia (404), como hoy.

## Opciones consideradas

- **Importar el PDF del estudio contable.** Descartada para esta pasada: el sistema ya tiene la línea pagada propia y la decisión de TK-70 es no liquidar oficialmente; el recibo se genera desde esa línea y queda identificado por su hash. Si el estudio emite su propio recibo, podrá importarse como evidencia adicional sin cambiar este modelo.
- **Guardar el PDF binario en la base.** Descartada: alcanza el snapshot JSON + huella; el PDF se regenera determinísticamente desde ese contenido.
- **Firma digital certificada del trabajador.** Diferida: no hay proveedor validado. La modalidad queda registrada como dato (`SIN_FIRMA`, `LECTURA_WEB`, `ESCRITA`) para incorporarla sin romper el modelo.

## Consecuencias

- RN-REC-01 a 05, UC-90/91 en `docs/02`/`docs/04`; tablas y funciones en `docs/03`.
- La emisión no crea líneas ni modifica la planilla: conciliación con un recibo real anonimizado queda como verificación del piloto con RRHH/estudio.
- Queda fuera: firma digital certificada, importación del PDF del estudio y envío masivo por correo (la entrega por correo se registra manualmente en esta pasada).
