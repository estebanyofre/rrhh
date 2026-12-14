# ADR 0029 · Licencias diferenciadas de faltas y vacaciones, con revisión humana del certificado

**Estado:** aceptado por el dueño en TK-73. Modelo genérico de empresa privada bajo régimen general, en la línea de TK-70 (ADR 0027): ningún convenio va fijo en el código.

## Contexto

Las faltas descuentan o no según su tipo y las vacaciones consumen un saldo anual. Las licencias de la LCT (arts. 158–161, 177 y 208–213) son otra cosa: nacen de un hecho (un nacimiento, una enfermedad), tienen la duración y la remuneración de su tipo, y una aprobada no debe leerse como falta ni como descuento. Hasta TK-73 el sistema no las modelaba y cualquier ausencia especial caía en «falta justificada», contaminando presentismo y novedades.

## Decisión

- **Catálogo por empresa, sembrado con los mínimos de la LCT.** Cada empresa tiene sus tipos de licencia editables (código único, unidad corridos/hábiles, días de referencia o variable, remunerada, exige certificado, categoría). Al crear la empresa un trigger siembra nacimiento (2), matrimonio (10), duelo familiar cercano (3), duelo de hermano (1), examen (2), mudanza (1), maternidad (90) y enfermedad inculpable (plazo variable, con certificado). El convenio puede mejorarlos; la carga concreta del piloto queda a cargo de RRHH y el estudio, como en TK-70.
- **Solicitud propia y carga autorizada, siempre con revisión.** El empleado pide para sí; RRHH/ADMIN cargan para otro con `licencias:cargar`. Toda solicitud nace `SOLICITADA` y la resuelve una persona (`licencias:aprobar`): el jefe de unidad solo los tipos sin certificado y solo ve datos operativos (sin motivo); los tipos con certificado los resuelve RRHH/ADMIN.
- **Certificado: constancia de presentación, nunca diagnóstico.** El tipo puede exigir certificado médico (art. 210). La solicitud registra `certificadoPresentado` (sí/no) y sin esa constancia no se aprueba. El documento en sí sigue el régimen de documentos del legajo con clasificación sensible (TK-88); adjuntarlo desde la solicitud es una evolución futura, no de esta pasada.
- **Solapamiento en dos momentos.** Al solicitar/cargar y al aprobar se controla contra licencias vivas y vacaciones aprobadas del mismo empleado (`LIC-SOLAPADA`). La carga retroactiva es válida, porque la enfermedad se avisa y se carga después.
- **Novedad sin descuento.** La consulta de novedades (UC-88) lista las aprobadas que comienzan en un período para el estudio, con la remuneración de referencia del tipo. El sistema no liquida oficialmente (TK-76/TK-83) y no reclasifica faltas históricas: cada registro anterior conserva su naturaleza.

## Opciones consideradas

- **Reutilizar faltas justificadas.** Descartada: mezclaba licencias pagas en el circuito de descuentos y presentismo, que es justo lo que el ticket pide separar.
- **Duraciones fijas en el código.** Descartada por la decisión de TK-70: los mínimos legales son semilla editable del catálogo, no constantes.
- **Aprobación automática con certificado adjunto.** Descartada: la revisión de documentos y casos dudosos es humana (RN-LIC-03); el archivo solo no aprueba nada.
- **Plazo monetario del art. 208 calculado en esta pasada.** Diferido: la enfermedad guarda el rango real y la remuneración de referencia del tipo; el cómputo por antigüedad y cargas llega con la liquidación (TK-76/TK-83).

## Consecuencias

- RN-LIC-01 a 06 y UC-85 a 89 quedan registrados en `docs/02-diseno-entidades.md` y `docs/04-uml.md`; las tablas y funciones, en `docs/03-der.md`.
- La planilla no cambia: ninguna licencia genera falta ni línea nueva. Cuando TK-76 una las novedades del estudio, la consulta UC-88 es la fuente de las licencias aprobadas.
- Queda fuera de esta pasada: el tope anual de licencias por examen (10 días, art. 158), la excedencia por maternidad (art. 177), el cómputo del plazo por antigüedad/cargas del art. 208 y las herramientas MCP de licencias.
