BEGIN;
SELECT plan(15);

SELECT is(
  (SELECT count(*) FROM public.conceptos c JOIN public.empresas e ON e.id = c.empresa_id
   WHERE e.id = (SELECT id FROM public.empresas ORDER BY id LIMIT 1)),
  8::bigint, 'UC-28: la empresa inicial carga los conceptos propuestos, sin tasas'
);
SELECT is((SELECT count(*) FROM public.conceptos_valores), 0::bigint, 'UC-28: los conceptos iniciales no traen tasas');

SELECT set_config('test.concepto_t51', (SELECT id::text FROM public.conceptos ORDER BY orden LIMIT 1), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 11, '2027-01-01'), NULL,
  'UC-28: RRHH carga la primera tasa');
SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 11.5, '2027-03-01'), NULL,
  'RN-LIQ-04: una tasa nueva cierra la anterior');
SELECT results_eq(
  $$ SELECT tasa, vigente_desde::text, vigente_hasta::text FROM public.conceptos_valores
     WHERE concepto_id = current_setting('test.concepto_t51')::bigint ORDER BY vigente_desde $$,
  $$ VALUES (11::numeric, '2027-01-01', '2027-02-28'), (11.5::numeric, '2027-03-01', NULL) $$,
  'RN-LIQ-04: queda una sola vigente y rangos contiguos'
);
SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 12, '2027-02-01'),
  'TASA-VIGENCIA-SOLAPADA', 'RN-LIQ-04: rechaza una vigencia solapada con la cerrada');
SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 12, '2027-03-01'),
  'TASA-VIGENCIA-SOLAPADA', 'RN-LIQ-04: rechaza repetir la vigencia vigente');
SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 101, '2027-04-01'),
  'LIQ-TASA-VALOR-INVALIDO', 'RN-LIQ-04: la tasa no supera 100');
SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 12, '2027-04-15'),
  'LIQ-TASA-VIGENCIA-INVALIDA', 'RN-LIQ-04: la vigencia empieza el día 1');
SELECT is(private.cargar_tasa_concepto(999999, 12, '2027-04-01'),
  'LIQ-CONCEPTO-NO-ENCONTRADO', 'UC-28: rechaza un concepto inexistente');
SELECT throws_ok(
  $$ UPDATE public.conceptos_valores SET tasa = 99
     WHERE concepto_id = current_setting('test.concepto_t51')::bigint AND vigente_hasta IS NOT NULL $$,
  '23514', NULL, 'RN-LIQ-04: un valor cerrado no se modifica'
);

-- TK-39: el alta con su catalogo inicial no es de la empresa del actor.
SELECT set_config('app.usuario_id', '', true);
INSERT INTO public.empresas (nombre) VALUES ('Empresa T5.1');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(
  (SELECT count(*) FROM public.conceptos c JOIN public.empresas e ON e.id = c.empresa_id WHERE e.nombre = 'Empresa T5.1'),
  8::bigint, 'UC-28: una empresa nueva también recibe los conceptos iniciales'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.cargar_tasa_concepto(current_setting('test.concepto_t51')::bigint, 12, '2027-04-01'),
  'AUT-SIN-PERMISO', 'UC-28: un empleado no carga tasas');
SELECT is(jsonb_array_length(private.consultar_conceptos()), 0,
  'UC-28: un empleado no consulta los conceptos');

SELECT ok(
  has_function_privilege('rrhh_app', 'private.cargar_tasa_concepto(bigint,numeric,date)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.consultar_conceptos()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.cargar_tasa_concepto(bigint,numeric,date)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'public.conceptos_valores', 'INSERT'),
  'UC-28: el rol de aplicación solo escribe mediante la función protegida'
);

SELECT * FROM finish();
ROLLBACK;
