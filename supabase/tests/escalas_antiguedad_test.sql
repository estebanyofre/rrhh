BEGIN;
SELECT plan(16);

INSERT INTO public.empresas (nombre) VALUES ('RN-VAC-01 A'), ('RN-VAC-01 B');

-- TK-46: la empresa del seed y una empresa nueva nacen con la escala inicial
-- (docs/03, sección 6), sin que nadie la cargue a mano.
SELECT results_eq(
  $$ SELECT s.anios_desde, s.anios_hasta, s.dias FROM public.escalas_antiguedad s
     JOIN public.empresas e ON e.id = s.empresa_id
     WHERE e.nombre = 'RRHH Demo S.A.' ORDER BY s.anios_desde $$,
  $$ VALUES (0::smallint, 5::smallint, 14::smallint), (6::smallint, 10::smallint, 21::smallint), (11::smallint, 20::smallint, 28::smallint), (21::smallint, NULL::smallint, 35::smallint) $$,
  'TK-46: la empresa del seed nace con la escala de antigüedad inicial'
);
SELECT results_eq(
  $$ SELECT s.anios_desde, s.anios_hasta, s.dias FROM public.escalas_antiguedad s
     JOIN public.empresas e ON e.id = s.empresa_id
     WHERE e.nombre = 'RN-VAC-01 A' ORDER BY s.anios_desde $$,
  $$ VALUES (0::smallint, 5::smallint, 14::smallint), (6::smallint, 10::smallint, 21::smallint), (11::smallint, 20::smallint, 28::smallint), (21::smallint, NULL::smallint, 35::smallint) $$,
  'TK-46: una empresa nueva nace con la escala de antigüedad inicial'
);
SELECT private.cargar_escala_antiguedad_inicial(
  (SELECT id FROM public.empresas WHERE nombre = 'RN-VAC-01 A'));
SELECT is(
  (SELECT count(*) FROM public.escalas_antiguedad s JOIN public.empresas e ON e.id = s.empresa_id
   WHERE e.nombre = 'RN-VAC-01 A'), 4::bigint,
  'TK-46: la carga inicial es idempotente y no duplica tramos'
);

-- El resto de la prueba carga sus propias escalas.
DELETE FROM public.escalas_antiguedad
WHERE empresa_id IN (SELECT id FROM public.empresas WHERE nombre IN ('RN-VAC-01 A', 'RN-VAC-01 B'));

SELECT lives_ok(
  $$ INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
     SELECT id, tramo.desde, tramo.hasta, tramo.dias
     FROM public.empresas CROSS JOIN (VALUES (0, 4, 14), (5, 9, 21), (10, NULL, 28)) tramo(desde, hasta, dias)
     WHERE nombre = 'RN-VAC-01 A' $$,
  'RN-VAC-01: acepta tramos contiguos y un tramo final sin tope'
);

SELECT throws_ok(
  $$ INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
     SELECT id, 4, 5, 18 FROM public.empresas WHERE nombre = 'RN-VAC-01 A' $$,
  '23P01', NULL, 'RN-VAC-01: rechaza solapamientos en los límites inclusivos'
);

SELECT throws_ok(
  $$ INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
     SELECT id, 20, NULL, 35 FROM public.empresas WHERE nombre = 'RN-VAC-01 A' $$,
  '23P01', NULL, 'RN-VAC-01: un tramo sin tope cubre todas las antigüedades superiores'
);

SELECT lives_ok(
  $$ INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
     SELECT id, 0, 4, 18 FROM public.empresas WHERE nombre = 'RN-VAC-01 B' $$,
  'RN-VAC-01: dos empresas pueden usar el mismo rango'
);

-- TK-39: los actores sembrados actuan en la empresa A de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'RN-VAC-01 A'), u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'JEFE_UNIDAD' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104')
  AND empresa_id <> (SELECT id FROM public.empresas WHERE nombre = 'RN-VAC-01 A');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(
  private.reemplazar_escala_antiguedad((SELECT id FROM public.empresas WHERE nombre = 'RN-VAC-01 A'), '[]'),
  'AUT-SIN-PERMISO', 'UC-22: rechaza a un jefe sin permiso'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.empresa_escala', (SELECT id::text FROM public.empresas WHERE nombre = 'RN-VAC-01 A'), true);
SELECT is(
  private.reemplazar_escala_antiguedad((SELECT id FROM public.empresas WHERE nombre = 'RN-VAC-01 A'),
    '[{"anios_desde":0,"anios_hasta":4,"dias":15},{"anios_desde":4,"dias":22}]'),
  'VAC-ESCALA-SOLAPADA', 'UC-22: rechaza un reemplazo solapado'
);
SELECT is(
  (SELECT count(*) FROM public.escalas_antiguedad s JOIN public.empresas e ON e.id = s.empresa_id
   WHERE e.nombre = 'RN-VAC-01 A'), 3::bigint, 'UC-22: el reemplazo fallido conserva los tramos anteriores'
);
SELECT ok(
  has_function_privilege('rrhh_app', 'private.reemplazar_escala_antiguedad(bigint,jsonb)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'public.escalas_antiguedad', 'DELETE')
  AND NOT has_function_privilege('authenticated', 'private.reemplazar_escala_antiguedad(bigint,jsonb)', 'EXECUTE'),
  'UC-22: el rol de aplicación solo puede escribir mediante la función protegida'
);
SELECT is(
  private.reemplazar_escala_antiguedad(current_setting('test.empresa_escala')::bigint,
    '[{"anios_desde":0,"anios_hasta":4,"dias":15},{"anios_desde":6,"dias":22}]'),
  'VAC-ESCALA-INVALIDA', 'UC-22: rechaza una escala con huecos'
);
SELECT results_eq(
  $$ SELECT s.dias FROM public.escalas_antiguedad s JOIN public.empresas e ON e.id = s.empresa_id
     WHERE e.nombre = 'RN-VAC-01 A' ORDER BY s.anios_desde $$,
  $$ VALUES (14::smallint), (21::smallint), (28::smallint) $$,
  'UC-22: un hueco revierte el reemplazo completo'
);
SELECT is(
  private.reemplazar_escala_antiguedad(current_setting('test.empresa_escala')::bigint,
    '[{"anios_desde":0,"dias":25}]'),
  NULL, 'UC-22: RRHH reemplaza la escala'
);
SELECT results_eq(
  $$ SELECT s.anios_desde, s.anios_hasta, s.dias FROM public.escalas_antiguedad s
     JOIN public.empresas e ON e.id = s.empresa_id WHERE e.nombre = 'RN-VAC-01 A' $$,
  $$ VALUES (0::smallint, NULL::smallint, 25::smallint) $$,
  'UC-22: solo queda la escala nueva de la empresa objetivo'
);
SELECT is(
  (SELECT s.dias FROM public.escalas_antiguedad s JOIN public.empresas e ON e.id = s.empresa_id
   WHERE e.nombre = 'RN-VAC-01 B'), 18::smallint, 'UC-22: conserva la escala de la otra empresa'
);

SELECT * FROM finish();
ROLLBACK;
