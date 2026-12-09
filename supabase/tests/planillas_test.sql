BEGIN;
SELECT plan(7);

SELECT has_table('public', 'planillas', 'UC-30: existe la tabla de planillas');

WITH empresa AS (
  INSERT INTO public.empresas (nombre) VALUES ('Prueba pgTAP UC-30') RETURNING id
)
SELECT set_config('test.empresa_planilla', id::text, true) FROM empresa;

INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_planilla')::bigint, 2450, 1, '2450-01-01', '2450-01-31');

SELECT set_config('test.periodo_planilla',
  (SELECT p.id::text FROM public.periodos_liquidacion p
   WHERE p.empresa_id = current_setting('test.empresa_planilla')::bigint
     AND p.anio = 2450 AND p.mes = 1), true);

SELECT lives_ok(
  $$ INSERT INTO public.planillas (periodo_id) VALUES (current_setting('test.periodo_planilla')::bigint) $$,
  'RN-LIQ-01: se puede registrar una planilla para un período'
);
SELECT throws_ok(
  $$ INSERT INTO public.planillas (periodo_id) VALUES (current_setting('test.periodo_planilla')::bigint) $$,
  '23505', NULL, 'RN-LIQ-01: no admite dos planillas del mismo período'
);
SELECT ok(
  (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.planillas'::regclass)
  AND NOT has_table_privilege('anon', 'public.planillas', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.planillas', 'SELECT'),
  'UC-30: RLS protege la tabla y la API pública no tiene acceso directo'
);

UPDATE public.planillas SET estado = 'PAGADA', pagada_en = '2450-02-01'
WHERE periodo_id = current_setting('test.periodo_planilla')::bigint;
SELECT throws_ok(
  $$ UPDATE public.planillas SET total_neto_pagar = 1
     WHERE periodo_id = current_setting('test.periodo_planilla')::bigint $$,
  '23514', NULL, 'RN-LIQ-25: no se modifican los importes de una planilla pagada'
);
SELECT throws_ok(
  $$ UPDATE public.planillas SET estado = 'BORRADOR', pagada_en = NULL
     WHERE periodo_id = current_setting('test.periodo_planilla')::bigint $$,
  '23514', NULL, 'RN-LIQ-25: una planilla pagada no vuelve a borrador'
);
SELECT throws_ok(
  $$ DELETE FROM public.planillas WHERE periodo_id = current_setting('test.periodo_planilla')::bigint $$,
  '23514', NULL, 'RN-LIQ-25: no se elimina una planilla pagada'
);

SELECT * FROM finish();
ROLLBACK;
