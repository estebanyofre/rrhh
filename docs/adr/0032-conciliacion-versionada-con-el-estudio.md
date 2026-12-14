# ADR 0032 · Conciliación versionada con el estudio; formato oficial pendiente de confirmación

**Estado:** aceptado por el dueño en TK-76.

## Contexto

RRHH prepara las novedades y el estudio contable liquida oficialmente (decisión de TK-70): presenta F.931 y las constancias de ARCA/Libro de Sueldos Digital. Hoy el sistema exporta la planilla a Excel para Finanzas, pero no hay un intercambio registrado con el estudio: no se sabe qué versión se envió, qué volvió, ni dónde difieren dos liquidaciones del mismo período. El formato oficial de ARCA (Libro de Sueldos Digital) tiene su propia especificación, que el estudio conoce y el sistema no debe inventar.

## Decisión

- **Exportación v1 propia, versionada e idempotente** (RN-CON-01, UC-94): CSV con CUIT de empresa, período y legajos, con importes en centavos. Cada contenido distinto es una versión con huella SHA-256; repetir el mismo contenido devuelve la versión vigente. Queda registrada quién la generó y cuándo.
- **Importación atómica e idempotente** (RN-CON-02, UC-95): el archivo de resultados se valida completo (encabezado, empresa y período coincidentes, legajos existentes) o no entra nada; la unicidad por huella hace que reimportarlo no duplique. Cada resultado guarda estado, neto oficial, aportes oficiales, constancia y la diferencia contra la línea del sistema al importar.
- **Conciliación visible por línea** (RN-CON-03, UC-96): `CONCILIADO` solo con `OK` y diferencia cero; el resto muestra la diferencia, el rechazo o la observación del estudio.
- **Rectificativas sin sobrescribir cierres** (RN-CON-04): sobre una planilla pagada, la diferencia se registra como rectificativa auditada (importe y motivo) y la planilla no se toca. Sin pagar, la corrección va por el flujo de ajustes vigente.
- **El formato oficial de ARCA/LSD y el F.931 son adaptadores futuros** sobre este mismo registro: cuando el estudio confirme el layout oficial, la exportación/importación lo adoptan cambiando el serializador, no el modelo.

## Opciones consideradas

- **Esperar el formato oficial para empezar.** Descartada: el circuito de versiones, huellas, diferencias y rectificativas es independiente del layout y el piloto puede empezar a conciliar ya con el CSV v1.
- **Importar fila por fila tolerando errores.** Descartada: un archivo a medias deja la conciliación en un estado falso; o entra todo o no entra nada.
- **Corregir la planilla pagada con la diferencia.** Descartada por ADR 0004: la pagada es inmutable; la diferencia vive en la rectificativa.

## Consecuencias

- RN-CON-01 a 04 y UC-94 a 96 en `docs/02`/`docs/04`; tablas y funciones en `docs/03`.
- El cierre paralelo con el estudio queda como verificación del piloto: el sistema no afirma cumplir el layout de ARCA hasta que el estudio lo confirme.
- Queda fuera: la presentación ante ARCA (F.931/LSD) desde el sistema, el envío automático por correo y la importación de otros formatos que el estudio proponga.
