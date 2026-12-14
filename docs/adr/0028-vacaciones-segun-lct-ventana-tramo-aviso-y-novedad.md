# ADR 0028 · Vacaciones según la LCT: escala, ventana, tramo mínimo, aviso y novedad de inicio

**Estado:** aceptado. TK-71 adecúa las vacaciones al régimen general (LCT arts. 150–157) dentro del modelo genérico de TK-70.

## Contexto

La escala inicial de antigüedad cargaba 0–4→14, 5–9→21, 10–19→28 y 20+→35 días, corridos un año respecto del art. 150 de la LCT (no exceda de 5 años→14; mayor de 5 y no exceda de 10→21; mayor de 10 y no exceda de 20→28; mayor de 20→35). Además, el goce no tenía ventana (art. 154: 1 de octubre al 30 de abril, salvo mutuo acuerdo), el fraccionamiento no exigía tramo mínimo (art. 154: cada tramo no inferior a 7 días corridos) y la aprobación no registraba la notificación escrita con anticipación no menor a 30 días (art. 154). La retribución debe satisfacerse al inicio del goce (art. 155), sin que el sistema liquide oficialmente (TK-70: RRHH prepara novedades para el estudio).

## Decisión

- **Escala inicial según el art. 150.** Las empresas nuevas nacen con 0–5→14, 6–10→21, 11–20→28 y 21+→35. Las escalas ya cargadas no se reescriben: manda la configuración de la empresa (UC-22), que puede ser más favorable por convenio.
- **Ventana de goce con excepción documentada.** El goce debe estar contenido entre el 1 de octubre del año del período vacacional y el 30 de abril del siguiente. Fuera de ventana solo se admite con una excepción registrada en la solicitud (mutuo acuerdo o convenio); sin excepción se rechaza.
- **Tramo mínimo de 7 días corridos.** Cada solicitud de goce fraccionado debe tener al menos 7 días corridos, salvo excepción documentada en la misma solicitud. La excepción es un texto obligatorio para habilitar cualquiera de las dos salvedades y queda auditada.
- **Aviso registrado, con advertencia si es menor a 30 días.** Al aprobar se guardan la fecha y el medio de la notificación escrita del inicio. Si la anticipación es menor a 30 días se advierte sin bloquear (mismo criterio que la cobertura, RN-VAC-15).
- **Novedad verificable de inicio.** Una consulta de vacaciones aprobadas que comienzan en un período, para pagar al inicio del goce (art. 155), sin liquidar oficialmente. Saldos y solicitudes históricas no se reescriben.

## Opciones consideradas

- **Reescribir las escalas ya cargadas de las empresas existentes.** Descartada: una escala puede ser legítimamente más favorable por convenio (art. 8 LCT) y reescribirla alteraría saldos calculados.
- **Solo advertir fuera de ventana o con tramos menores.** Descartada: TK-71 pide adecuar el goce a la LCT; la advertencia queda para el aviso menor a 30 días, donde el hecho ya ocurrió al aprobar.
- **Liquidar el sueldo vacacional en el sistema.** Descartada por TK-70: RRHH prepara novedades para el estudio; la liquidación oficial es TK-76/TK-83.

## Consecuencias

- RN-VAC-05 y RN-VAC-06 se reescriben y nacen RN-VAC-17 (aviso) y RN-VAC-18 (novedad de inicio) en `docs/02-diseno-entidades.md`; UC-24/UC-25 se amplían y nace UC-84 en `docs/04-uml.md`.
- La validación contra el convenio concreto de la empresa piloto sigue siendo carga de RRHH y el estudio (TK-70); el sistema aporta la ventana, el tramo y la excepción documentada.
- El comienzo en lunes/hábil (art. 151) y la temporada de verano cada tres años (art. 154) quedan contrastados pero fuera de esta pasada.
