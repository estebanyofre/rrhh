BEGIN;
SELECT plan(15);

-- TK-67: empresa y categorías de prueba (mensual y horaria).
INSERT INTO public.empresas (nombre) VALUES ('TK67 horas extra');
SELECT set_config('test.empresa_tk67', (SELECT id::text FROM public.empresas WHERE nombre = 'TK67 horas extra'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_tk67')::bigint, 'TK67M', 'Mensual TK67', 'MENSUAL';
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_tk67')::bigint, 'TK67H', 'Horaria TK67', 'HORARIA';
SELECT set_config('test.cat_mensual_tk67', (SELECT id::text FROM public.categorias WHERE codigo = 'TK67M'), true);
SELECT set_config('test.cat_horaria_tk67', (SELECT id::text FROM public.categorias WHERE codigo = 'TK67H'), true);
INSERT INTO public.empresas (nombre) VALUES ('TK67 otra empresa');
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT id, 'TK67X', 'Ajena TK67', 'MENSUAL' FROM public.empresas WHERE nombre = 'TK67 otra empresa';
SELECT set_config('test.cat_ajena_tk67', (SELECT id::text FROM public.categorias WHERE codigo = 'TK67X'), true);

-- TK-39: los actores sembrados actúan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk67')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk67')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk67'), true);

-- TK-67: RRHH guarda el criterio diario (8 h) con divisor propio de la categoría mensual.
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 480, 240, '2027-01-01'::date, 'Criterio inicial'),
  NULL, 'TK-67: RRHH guarda el criterio diario con umbral y divisor');

-- TK-67: la misma vigencia se solapa; el umbral y el divisor se validan.
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint,
    'MENSUAL'::public.horas_extra_alcance, 11520, 200, '2027-01-01'::date, NULL),
  'LIQ-HORAS-EXTRA-VIGENCIA-SOLAPADA', 'TK-67: una vigencia que se solapa se rechaza');
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 1441, 240, '2027-02-01'::date, NULL),
  'LIQ-HORAS-EXTRA-VALOR-INVALIDO', 'TK-67: el umbral diario mayor que un día es inválido');
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint,
    'MENSUAL'::public.horas_extra_alcance, 11520, NULL, '2027-02-01'::date, NULL),
  'LIQ-HORAS-EXTRA-VALOR-INVALIDO', 'TK-67: la categoría mensual exige divisor');

-- TK-67: la categoría horaria no lleva divisor (su precio ya es por hora).
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_horaria_tk67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 480, 240, '2027-01-01'::date, NULL),
  'LIQ-HORAS-EXTRA-VALOR-INVALIDO', 'TK-67: la categoría horaria no admite divisor');
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_horaria_tk67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 480, NULL, '2027-01-01'::date, NULL),
  NULL, 'TK-67: RRHH guarda el criterio diario de la categoría horaria sin divisor');

-- TK-67: una nueva vigencia mensual cierra la anterior el día previo; el historial queda.
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint,
    'MENSUAL'::public.horas_extra_alcance, 11520, 200, '2027-03-01'::date, 'Pasa a mensual'),
  NULL, 'TK-67: RRHH guarda la vigencia mensual siguiente');
SELECT results_eq(
  $$ SELECT vigente_hasta::text FROM public.categoria_horas_extra
      WHERE categoria_id = current_setting('test.cat_mensual_tk67')::bigint AND alcance = 'DIARIO' $$,
  $$ VALUES ('2027-02-28') $$,
  'TK-67: la vigencia anterior se cierra el día previo y conserva su historial');

-- TK-67 · RN-AUT-03: sin categorias:administrar no configura.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 480, 240, '2027-04-01'::date, NULL),
  'AUT-SIN-PERMISO', 'TK-67 · RN-AUT-03: un empleado sin permiso no configura horas extra');

-- TK-67 · RN-AUT-04: una categoría de otra empresa está fuera de alcance.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_ajena_tk67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 480, 240, '2027-01-01'::date, NULL),
  'CAT-NO-ENCONTRADA', 'TK-67 · RN-AUT-04: la categoría de otra empresa no se configura');

-- TK-67: el historial y la configuración vigente por fecha se pueden consultar.
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(
      private.consultar_horas_extra_categoria(current_setting('test.cat_mensual_tk67')::bigint)) h
      WHERE h->>'alcance' = 'DIARIO' AND (h->>'umbralMinutos')::int = 480
        AND (h->>'divisorHoras')::int = 240 AND h->>'vigenteHasta' = '2027-02-28' $$,
  $$ VALUES (1::bigint) $$,
  'TK-67: el historial conserva la configuración diaria cerrada');
SELECT is(
  (private.hora_extra_categoria_vigente(current_setting('test.cat_mensual_tk67')::bigint, '2027-02-15'::date))->>'alcance',
  'DIARIO', 'TK-67: la configuración vigente en febrero es la diaria');
SELECT is(
  (private.hora_extra_categoria_vigente(current_setting('test.cat_mensual_tk67')::bigint, '2027-03-01'::date))->>'alcance',
  'MENSUAL', 'TK-67: la configuración vigente en marzo es la mensual');
SELECT is(private.hora_extra_categoria_vigente(current_setting('test.cat_mensual_tk67')::bigint, '2026-12-31'::date),
  NULL, 'TK-67: antes de la primera vigencia no hay configuración');

-- TK-67 · RN-AUD-02: los cambios quedan auditados.
SELECT ok(
  (SELECT count(*) >= 3 FROM public.auditoria_eventos
      WHERE entidad = 'categoria_horas_extra'
        AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid),
  'TK-67 · RN-AUD-02: altas y cierres de configuración quedan auditados');

SELECT * FROM finish();
ROLLBACK;
