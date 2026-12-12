---
status: accepted
---

# La escala de antigüedad inicial nace con la empresa

## Contexto

La escala inicial de vacaciones (0 a 4 años: 14 días; 5 a 9: 21; 10 a 19: 28; 20 o más: 35) está aprobada en `docs/03-der.md` (sección 6) y en `docs/06-plan-de-implementacion.md`. Se cargaba con la migración de backfill `20261209203000_escala_vacaciones_por_defecto.sql`, que inserta los cuatro tramos para las empresas existentes sin escala. En una base recién creada esa migración corre antes de que el seed inserte sus empresas, así que `escalas_antiguedad` queda vacía y UC-23 (calcular saldos) falla con `VAC-ESCALA-INCOMPLETA` hasta que RRHH carga la escala a mano. Una empresa creada después por el super admin nacía igual, sin escala.

El ADR 0015 ya establece que una empresa nace con sus catálogos iniciales por trigger: así se cargan las formas de pago, los conceptos, los catálogos de disciplina y los recargos de horas.

## Decisión

La escala inicial se carga al crear la empresa, con el mismo patrón que el resto de los catálogos iniciales: `private.cargar_escala_antiguedad_inicial(empresa)` inserta los cuatro tramos solo si la empresa todavía no tiene ninguno, y el trigger `inicializar_escala_antiguedad` AFTER INSERT sobre `public.empresas` la invoca para cada fila nueva. La migración `20261212180000_escala_antiguedad_inicial.sql` (TK-46) crea ambas piezas y rellena (backfill) a las empresas existentes sin escala, sin pisar una escala ya cargada.

Como el trigger dispara sobre cualquier INSERT en `empresas`, la escala nace igual por el alta del super admin (`private.registrar_empresa_de_plataforma`, que inserta la fila), por el seed (que también inserta empresas) y por una inserción directa. No hace falta tocar `supabase/seed.sql`, que se genera desde la matriz de permisos. RRHH sigue pudiendo reemplazar la escala con UC-22; los valores iniciales son el régimen general argentino **a validar con el convenio de cada empresa** (docs/03, sección 6).

## Opciones consideradas

- **Sembrar la escala en `supabase/seed.sql`** (vía `scripts/generar-seed.mjs`). Descartada: solo cubriría al seed local; una empresa creada por el super admin seguiría naciendo sin escala y UC-23 fallaría igual.
- **Dejar que RRHH cargue la escala al configurar la empresa nueva.** Descartada: es el estado actual que motiva el ticket; el primer cálculo de saldos falla con `VAC-ESCALA-INCOMPLETA` y nada en la pantalla de configuración de empresa indica que falta ese paso.
- **Cargar la escala desde el caso de uso de alta de empresa.** Descartada: el alta ya va por una función SQL (`private.registrar_empresa_de_plataforma`) y el trigger cubre además al seed y a las inserciones directas, con el mismo patrón probado de los demás catálogos iniciales.

## Consecuencias

- Toda empresa nueva, por cualquier vía, nace con la escala de 14/21/28/35 días y UC-23 puede calcular saldos sin un paso manual previo.
- El backfill de `20261209203000` queda como histórico: ya no es la vía de carga de empresas nuevas, pero su criterio (no pisar una escala existente) se conserva en `private.cargar_escala_antiguedad_inicial`.
- `RN-ORG-08` (02-diseno-entidades) y las secciones 6 y 14 de `docs/03-der.md` nombran ahora a la escala entre los datos iniciales de una empresa.
