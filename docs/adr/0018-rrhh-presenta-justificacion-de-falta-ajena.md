---
status: accepted
---

# RRHH presenta la justificación de una falta ajena de su empresa

## Contexto

El catálogo de UC-18 (`docs/04-uml.md`, sección 5.2) y la matriz de permisos (sección 3.2) dan `faltas:justificar` a ADMIN, RRHH y EMPLEADO, y el detalle de falta (`docs/05-diseno-de-interfaz.md`, sección 6.6) dice que RRHH puede hacer todo en esa pantalla. Pero `private.falta_propia_para_justificar` y `private.justificar_falta` solo aceptaban al titular del legajo (`empleados.usuario_id = actor.id`), así que la consulta previa de la pantalla devolvía nada para RRHH sobre una falta ajena y el formulario nunca aparecía (TK-47).

RN-FAL-08 decía «Un empleado solo justifica sus propias faltas», sin nombrar la vía de RRHH que la matriz ya habilitaba.

## Decisión

Se implementa la vía prevista en la matriz, con el mismo alcance por empresa de UC-24 (solicitar vacaciones para otro) y TK-45 (detalle de revisión de una falta):

- Quien presenta necesita `faltas:justificar` activo en la **empresa activa** (RN-AUT-03 y RN-AUT-04).
- El titular del legajo justifica su propia falta, sea cual sea su perfil.
- ADMIN o RRHH puede presentar la justificación de **cualquier falta de la empresa activa**, también de otro empleado.
- Un EMPLEADO (o cualquier otro perfil sin alcance de empresa) solo la propia; JEFE_UNIDAD y FINANZAS no tienen el permiso en la matriz y quedan fuera con `AUT-SIN-PERMISO`, sin ampliarles el permiso en este cambio.

Para ambas vías rigen las mismas reglas: el texto es obligatorio y, si la condición guardada en la falta al registrarse exige certificado, hace falta adjuntar uno (RN-FAL-05); solo se presenta desde `SIN_JUSTIFICAR` o `RECHAZADA` y la falta queda `PENDIENTE_REVISION` (RN-FAL-07); quien presenta no cambia el tipo ni las fechas (RN-FAL-08). El adjunto guarda a quien lo subió (`falta_adjuntos.subido_por`). La migración `20261212190000_justificar_falta_rrhh.sql` (TK-47) reemplaza a `private.falta_propia_para_justificar` por `private.falta_para_justificar` y suma el predicado de empresa activa a ambas funciones.

## Opciones consideradas

- **Acotar UC-18 al Empleado** (quitar `faltas:justificar` a RRHH y ADMIN en la matriz). Descartada por decisión del negocio en TK-47: RRHH carga y sigue estos trámites a diario, igual que ya puede solicitar vacaciones para otro empleado (UC-24, M1.4).
- **Habilitar también al jefe de unidad** sobre su unidad. Descartada: la matriz no le da `faltas:justificar` (sí `faltas:registrar` y `faltas:revisar`); habilitarlo es un cambio de matriz aparte, no de este ticket.
- **Que RRHH apruebe directo lo que carga.** Descartada: presentación y revisión son pasos distintos (UC-18 y UC-19); lo presentado queda `PENDIENTE_REVISION` igual que la vía propia.

## Consecuencias

- La pantalla de detalle ofrece el formulario de justificación a RRHH y ADMIN sobre cualquier falta de su empresa (sin justificar o rechazada), y sigue ofreciéndoselo al empleado solo sobre la suya.
- RN-FAL-08 (`docs/02-diseno-entidades.md`), el flujo 5.2 de `docs/04-uml.md`, el párrafo de UC-18 en `docs/03-der.md` (sección 5), el glosario y el manual nombran ahora ambas vías.
- Sin cambios de esquema: no se agrega una columna de «presentada por» a `faltas`; queda el `subido_por` del adjunto, igual que en la vía propia.
