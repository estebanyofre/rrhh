# ADR 0026 · Conservación manual de documentos y solicitudes de titulares

**Estado:** aceptado. TK-88 implementa bloqueos de conservación y el circuito de solicitudes del titular.

## Contexto

ADR 0024 dejó dos piezas abiertas: no hay un plazo fijo ni vencimiento automático para la documentación laboral, y ADMIN o RRHH decide manualmente cada eliminación; las copias de seguridad quedan a cargo de la administración del servidor. Faltaba un modo de preservar un documento ante una obligación o un reclamo sin inventar plazos legales, y un canal acotado para que el titular pida acceso, rectificación o supresión sin exponer datos de otra empresa ni abrir una bandeja de texto libre sobre documentos sensibles.

## Decisión

- **Bloqueo de conservación manual, sin vencimiento.** ADMIN o RRHH de la empresa exacta del documento puede bloquearlo y levantarlo, con el permiso del módulo según el tipo (`personal:escribir` para documentos del legajo; `disciplina:leer` para certificados de faltas) y un motivo obligatorio de 1 a 500 caracteres. No se codifica ningún plazo legal: cada bloqueo guarda actor, fecha y motivo de creación y de levantamiento, admite un único bloqueo activo por documento y muere solo por levantamiento manual.
- **La eliminación se frena en dos momentos.** Con bloqueo vigente, UC-79 no puede preparar un borrado nuevo. Si el bloqueo se registra cuando el borrado ya está preparado, la confirmación no elimina los metadatos ni audita el borrado: la operación queda pendiente hasta levantar el bloqueo y reintentarla. El bloqueo no restaura un objeto de Storage que una operación ya iniciada hubiera retirado antes de su registro; por eso la vía normal es bloquear antes de iniciar cualquier eliminación.
- **Motivos solo para quien gestiona.** El listado de bloqueos, con motivos y nombre del archivo, solo se expone a ADMIN o RRHH de la misma empresa. Los listados habituales de documentos solo indican `bloqueadoConservacion` cuando el bloqueo está activo, sin revelar el motivo.
- **Solicitudes del titular sin texto libre.** El usuario vinculado al legajo de la empresa exacta puede pedir acceso, rectificación o supresión, en general o sobre un documento propio concreto, y solo ve sus solicitudes. ADMIN o RRHH de esa empresa las lista y las marca atendidas con actor y fecha. La aplicación no acepta mensajes libres en este circuito, para no incentivar diagnósticos ni datos clínicos fuera de los documentos existentes.
- **Atender no ejecuta el derecho.** Marcar atendida una solicitud no concede acceso a un documento sensible, no rectifica datos y no elimina archivos. El resultado concreto sigue las reglas propias de cada operación: la clasificación y el acceso de UC-78/RN-EMP-13 y RN-FAL-14, la rectificación por su caso de uso, y la eliminación manual y auditada de UC-79, siempre frenada por un bloqueo vigente de UC-80.

## Opciones consideradas

- **Plazos automáticos por tipo documental.** Descartada: no hay un plazo legal validado para esta implementación y ADR 0024 ya fijó la conservación manual. Un vencimiento automático podría borrar documentación que debe preservarse o conservar otra que ya no corresponde.
- **Buzón con mensaje libre del titular.** Descartada: mezclaría pedidos de derechos con contenido clínico o sensible no estructurado. El tipo de solicitud y el documento opcional bastan para enrutar la gestión de RRHH.
- **Que “atender” ejecute automáticamente la supresión o el acceso.** Descartada: cada derecho tiene autorizaciones distintas; en particular, solo ADMIN y RRHH ven documentos sensibles y ninguna solicitud concede ese acceso al titular.

## Consecuencias

- La regla queda como RN-DOC-02 y RN-DOC-03 en `docs/02-diseno-entidades.md`, con UC-80 y UC-81 en `docs/04-uml.md`, las tablas privadas y funciones en `docs/03-der.md`, y los términos **bloqueo de conservación** y **solicitud del titular** en el glosario.
- Las copias de seguridad y su restauración siguen fuera de la aplicación, a cargo de la administración del servidor (ADR 0024). Bloquear o eliminar desde RRHH opera sobre el almacenamiento activo; tampoco este ADR promete una purga de copias.
- Si en el futuro se validan plazos legales por tipo documental o un canal formal con Higiene y Seguridad u otro responsable, habrá que revisar esta decisión con un ADR nuevo; hasta entonces, ningún documento vence solo.
