# ADR 0024 · Documentos sensibles: solo Admin y RRHH de la empresa activa

**Estado:** aceptado. TK-72 aplica los controles de acceso a los certificados de faltas y a los documentos del legajo.

## Contexto

Un certificado de falta puede contener información personal sensible. Antes de TK-72, listar, ver y descargar esos archivos se decidía con el permiso de lectura de disciplina más el alcance habitual (titular del legajo o RRHH en la base; también jefe de unidad en la matriz de permisos). Eso dejaba el acceso al archivo atado a quién podía leer la disciplina, no a quién debe ver el documento.

## Decisión

- Un **documento sensible** solo se puede listar, ver y descargar si se cumplen a la vez: el perfil es `ADMIN` o `RRHH`, la membresía y el permiso correspondiente están activos sobre la **empresa activa**, y el documento pertenece a esa empresa. Para los certificados de faltas, el permiso de lectura correspondiente es `disciplina:leer`. El super admin, sin membresía en la empresa, no accede a datos de negocio aunque administre la plataforma.
- **Subir no es ver.** En los certificados de faltas no cambian los permisos de carga de UC-18: el titular adjunta el certificado de su propia falta y ADMIN o RRHH —con `faltas:justificar` en la empresa activa— adjuntan el de cualquier falta de su empresa (ADR 0018). Adjuntar no habilita por sí solo a listar, ver ni descargar: ni el titular sobre el certificado que él mismo subió, ni el jefe de unidad ni Finanzas reciben el listado ni la URL firmada. Esto no cambia quién resuelve una justificación (RN-FAL-06); cambia solo quién accede al archivo.
- **Documentos del legajo:** todos los adjuntos nuevos e históricos son sensibles hasta su clasificación expresa por ADMIN o RRHH de la empresa activa con `personal:escribir`. El titular conserva el listado y descarga de sus propios documentos clasificados como no sensibles. La reclasificación se aplica a las solicitudes siguientes; las URLs previamente firmadas caducan según su vigencia.

## Opciones consideradas

- **Dejar que el titular vea y descargue solo sus propios certificados.** Descartada por la decisión del usuario: solo Admin y RRHH ven documentos sensibles. El titular conserva la carga (UC-18), no la lectura del archivo.

## Consecuencias

- Cada solicitud autorizada de vista previa o descarga de un certificado registra `SOLICITAR_ACCESO` en `auditoria_eventos`, con usuario, empresa, identificador del adjunto y modo. No registra nombre, ruta, URL ni contenido. El evento se confirma antes de firmar la URL: acredita la solicitud autorizada, no la firma exitosa ni la transferencia del archivo desde Storage.

- La regla queda como RN-FAL-14 en `docs/02-diseno-entidades.md`, con su reflejo en los casos de uso (`docs/04-uml.md`, sección 5.2), las políticas y el almacenamiento (`docs/03-der.md`) y la autorización y los buckets (`docs/01-arquitectura.md`). El término **documento sensible** entra en el glosario.
- **Conservación:** no hay un plazo fijo ni un vencimiento automático por tipo documental. ADMIN o RRHH de la empresa activa decide cuándo eliminar un archivo (UC-79, RN-DOC-01). La aplicación registra la solicitud, retira el acceso, elimina el objeto de Storage y confirma el borrado de los metadatos. Si falla un paso posterior a la solicitud, el borrado queda pendiente y puede reintentarse. Las copias de seguridad y restauraciones son responsabilidad de los administradores del servidor; el borrado desde RRHH opera sobre el almacenamiento activo.
