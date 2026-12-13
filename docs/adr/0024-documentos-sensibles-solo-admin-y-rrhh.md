# ADR 0024 · Documentos sensibles: solo Admin y RRHH de la empresa activa

**Estado:** aceptado. La entrega parcial (TK-72) lo implementa para los certificados de faltas; la clasificación de los documentos del legajo y su política de conservación quedan pendientes y no forman parte de esta entrega.

## Contexto

Un certificado de falta puede contener información personal sensible. Antes de TK-72, listar, ver y descargar esos archivos se decidía con el permiso de lectura de disciplina más el alcance habitual (titular del legajo o RRHH en la base; también jefe de unidad en la matriz de permisos). Eso dejaba el acceso al archivo atado a quién podía leer la disciplina, no a quién debe ver el documento.

## Decisión

- Un **documento sensible** solo se puede listar, ver y descargar si se cumplen a la vez: el perfil es `ADMIN` o `RRHH`, la membresía y el permiso correspondiente están activos sobre la **empresa activa**, y el documento pertenece a esa empresa. Para los certificados de faltas, el permiso de lectura correspondiente es `disciplina:leer`. El super admin, sin membresía en la empresa, no accede a datos de negocio aunque administre la plataforma.
- **Subir no es ver.** En los certificados de faltas no cambian los permisos de carga de UC-18: el titular adjunta el certificado de su propia falta y ADMIN o RRHH —con `faltas:justificar` en la empresa activa— adjuntan el de cualquier falta de su empresa (ADR 0018). Adjuntar no habilita por sí solo a listar, ver ni descargar: ni el titular sobre el certificado que él mismo subió, ni el jefe de unidad ni Finanzas reciben el listado ni la URL firmada. Esto no cambia quién resuelve una justificación (RN-FAL-06); cambia solo quién accede al archivo.
- **Alcance parcial (TK-72):** la entrega cubre el listado, la vista previa y la descarga de los **certificados de faltas**, siempre mediante URL firmada generada en el servidor después de verificar lo anterior. No cubre los **documentos del legajo** (`empleado_documentos`, bucket `legajo-documentos`): todavía no hay una clasificación que diga qué documentos del legajo son sensibles, ni una política de conservación (plazos de retención y borrado, también tras la baja). Hasta que eso se decida, no se afirma que los documentos del legajo ya cumplan esta decisión.

## Opciones consideradas

- **Dejar que el titular vea y descargue solo sus propios certificados.** Descartada por la decisión del usuario: solo Admin y RRHH ven documentos sensibles. El titular conserva la carga (UC-18), no la lectura del archivo.

## Consecuencias

- Cada solicitud autorizada de vista previa o descarga de un certificado registra `SOLICITAR_ACCESO` en `auditoria_eventos`, con usuario, empresa, identificador del adjunto y modo. No registra nombre, ruta, URL ni contenido. El evento se confirma antes de firmar la URL: acredita la solicitud autorizada, no la firma exitosa ni la transferencia del archivo desde Storage.

- La regla queda como RN-FAL-14 en `docs/02-diseno-entidades.md`, con su reflejo en los casos de uso (`docs/04-uml.md`, sección 5.2), las políticas y el almacenamiento (`docs/03-der.md`) y la autorización y los buckets (`docs/01-arquitectura.md`). El término **documento sensible** entra en el glosario.
- Queda pendiente, en un cambio separado: clasificar los documentos del legajo, definir su conservación y aplicarles entonces el mismo patrón (perfil Admin o RRHH, empresa activa y permiso correspondiente a cada tipo de documento). Hasta entonces, las políticas vigentes de `empleado_documentos` se documentan como interim y no como cumplimiento de esta decisión.
