---
status: accepted
---

# La cobertura de vacaciones solo advierte

Un grupo de cobertura expresa una necesidad operativa —por ejemplo, que entre los gomeros quede al menos una persona disponible—, pero la aprobación de vacaciones sigue siendo una decisión de RRHH o del jefe de unidad. Si la advertencia bloqueara, una regla de cobertura mal cargada o desactualizada impediría aprobar cualquier solicitud del grupo aunque el responsable conociera el contexto.

## Decisión

La cobertura se mide por jornada programada y solo genera advertencias. Las vacaciones aprobadas cuentan para la cobertura mínima y las solicitudes pendientes también advierten; otras ausencias no cuentan. La advertencia se muestra al elegir fechas y se recalcula al aprobar, en la misma transacción que el saldo y la aprobación. Nunca devuelve un error de bloqueo ni deshabilita la acción. El mensaje expone grupo, fechas, disponibles y mínimo, sin datos de empleados fuera del alcance del actor (RN-VAC-13 a RN-VAC-16).

## Considered options

- **Bloquear la aprobación bajo el mínimo.** Descartada por decisión del usuario: quita autonomía a quien aprueba y puede paralizar vacaciones por una regla de cobertura desactualizada.
- **Bloquear con excepción autorizada y motivo.** Descartada por decisión del usuario: agrega un circuito de excepción que hoy no se necesita; basta la advertencia visible y auditada por el flujo de aprobación.
- **Medir por día corrido.** Descartada: un día sin jornada no afecta la cobertura operativa de ese día; la medición aprobada usa la jornada programada de M2.1.

## Consequences

- Una aprobación puede dejar un grupo bajo su cobertura mínima; la pantalla y la revisión conservan la advertencia para que RRHH decida con ese dato visible.
- Al activar o cambiar una regla pueden aparecer conflictos preexistentes: se informan, pero no se modifican vacaciones ya aprobadas.
- Si en el futuro se quiere bloquear, hará falta una decisión explícita nueva y una regla que redefina RN-VAC-15.
