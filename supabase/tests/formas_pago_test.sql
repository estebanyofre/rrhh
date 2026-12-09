BEGIN;
SELECT plan(4);

SELECT results_eq(
  $$ SELECT f.codigo, f.porcentaje_rd, f.porcentaje_mt FROM public.formas_pago f
    JOIN public.empresas e ON e.id = f.empresa_id
    WHERE e.nombre = 'RRHH Demo S.A.' AND f.activo ORDER BY f.codigo $$,
  $$ VALUES ('DEPENDENCIA_100'::text, 100.00::numeric, 0.00::numeric),
            ('MIXTO_50_50', 50.00, 50.00), ('MONOTRIBUTO_100', 0.00, 100.00) $$,
  'T2.1: la empresa local tiene las tres formas de pago del DER'
);

INSERT INTO public.empresas (nombre) VALUES ('Prueba catálogo inicial');
SELECT is(
  (SELECT count(*) FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
   WHERE e.nombre = 'Prueba catálogo inicial'), 3::bigint,
  'T2.1: una empresa nueva recibe las formas de pago sin cargar el seed'
);
SELECT throws_ok(
  $$ INSERT INTO public.formas_pago (empresa_id, codigo, nombre, porcentaje_rd, porcentaje_mt)
     SELECT id, 'INVALIDA', 'Inválida', 65, 40 FROM public.empresas WHERE nombre = 'Prueba catálogo inicial' $$,
  '23514', NULL, 'RN-LIQ-02: se rechaza una distribución que no suma 100'
);
SELECT ok(
  has_table_privilege('rrhh_app', 'public.formas_pago', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.formas_pago', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'public.formas_pago', 'UPDATE'),
  'El catálogo se consulta mediante el rol de aplicación, sin edición habilitada todavía'
);

SELECT * FROM finish();
ROLLBACK;
