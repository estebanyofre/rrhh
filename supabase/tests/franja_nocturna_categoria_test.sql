BEGIN;
SELECT plan(15);

-- TK-68 · UC-77 · RN-LIQ-49: empresa y categoría de prueba.
INSERT INTO public.empresas (nombre) VALUES ('TK68 franja nocturna');
SELECT set_config('test.empresa_tk68', (SELECT id::text FROM public.empresas WHERE nombre = 'TK68 franja nocturna'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_tk68')::bigint, 'TK68M', 'Mensual TK68', 'MENSUAL';
SELECT set_config('test.cat_tk68', (SELECT id::text FROM public.categorias WHERE codigo = 'TK68M'), true);
INSERT INTO public.empresas (nombre) VALUES ('TK68 otra empresa');
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT id, 'TK68X', 'Ajena TK68', 'MENSUAL' FROM public.empresas WHERE nombre = 'TK68 otra empresa';
SELECT set_config('test.cat_ajena_tk68', (SELECT id::text FROM public.categorias WHERE codigo = 'TK68X'), true);

-- TK-39: los actores sembrados actúan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk68')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk68')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk68'), true);

-- TK-68 · RN-LIQ-49: RRHH guarda la franja legal por defecto (21:00–06:00).
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1260, 360, '2027-01-01'::date, 'Franja inicial'),
  NULL, 'TK-68 · RN-LIQ-49: RRHH guarda la franja legal 21:00–06:00');

-- TK-68 · RN-LIQ-49: la misma vigencia se solapa; los minutos y la reducción se validan.
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1200, 420, '2027-01-01'::date, NULL),
  'LIQ-FRANJA-NOCTURNA-VIGENCIA-SOLAPADA', 'TK-68: una vigencia que se solapa se rechaza');
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1440, 360, '2027-02-01'::date, NULL),
  'LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO', 'TK-68: un inicio fuera de rango es inválido');
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1320, 360, '2027-02-01'::date, NULL),
  'LIQ-FRANJA-NOCTURNA-REDUCIDA', 'TK-68 · RN-LIQ-49: empezar a las 22:00 reduce la franja legal');
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1260, 300, '2027-02-01'::date, NULL),
  'LIQ-FRANJA-NOCTURNA-REDUCIDA', 'TK-68 · RN-LIQ-49: terminar a las 05:00 reduce la franja legal');

-- TK-68 · RN-LIQ-49: una extensión más favorable (20:00–07:00) cierra la anterior el día previo.
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1200, 420, '2027-03-01'::date, 'Extensión por CCT'),
  NULL, 'TK-68 · RN-LIQ-49: RRHH guarda la extensión 20:00–07:00');
SELECT results_eq(
  $$ SELECT vigente_hasta::text FROM public.categoria_franja_nocturna
      WHERE categoria_id = current_setting('test.cat_tk68')::bigint AND desde_minutos = 1260 $$,
  $$ VALUES ('2027-02-28') $$,
  'TK-68: la vigencia anterior se cierra el día previo y conserva su historial');

-- TK-68 · UC-77 · RN-AUT-03: sin categorias:administrar no configura ni consulta.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint,
    1260, 360, '2027-04-01'::date, NULL),
  'AUT-SIN-PERMISO', 'TK-68 · UC-77 · RN-AUT-03: un empleado sin permiso no configura la franja');
SELECT is(private.consultar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint),
  '[]'::jsonb, 'TK-68 · UC-77 · RN-AUT-03: un empleado sin permiso no consulta el historial');

-- TK-68 · UC-77 · RN-AUT-04: una categoría de otra empresa está fuera de alcance.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_franja_nocturna_categoria(current_setting('test.cat_ajena_tk68')::bigint,
    1260, 360, '2027-01-01'::date, NULL),
  'CAT-NO-ENCONTRADA', 'TK-68 · UC-77 · RN-AUT-04: la categoría de otra empresa no se configura');

-- TK-68 · UC-77: el historial y la franja vigente por fecha se pueden consultar.
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(
      private.consultar_franja_nocturna_categoria(current_setting('test.cat_tk68')::bigint)) h
      WHERE (h->>'desdeMinutos')::int = 1260 AND (h->>'hastaMinutos')::int = 360
        AND h->>'vigenteHasta' = '2027-02-28' $$,
  $$ VALUES (1::bigint) $$,
  'TK-68: el historial conserva la franja legal cerrada');
SELECT is(
  (private.franja_nocturna_categoria_vigente(current_setting('test.cat_tk68')::bigint, '2027-02-15'::date))->>'desdeMinutos',
  '1260', 'TK-68 · RN-LIQ-49: la franja vigente en febrero es la legal');
SELECT is(
  (private.franja_nocturna_categoria_vigente(current_setting('test.cat_tk68')::bigint, '2027-03-01'::date))->>'hastaMinutos',
  '420', 'TK-68 · RN-LIQ-49: la franja vigente en marzo es la extensión');
SELECT is(private.franja_nocturna_categoria_vigente(current_setting('test.cat_tk68')::bigint, '2026-12-31'::date),
  NULL, 'TK-68: antes de la primera vigencia no hay configuración (rige la legal)');

-- TK-68 · RN-AUD-02: los cambios quedan auditados.
SELECT ok(
  (SELECT count(*) >= 3 FROM public.auditoria_eventos
      WHERE entidad = 'categoria_franja_nocturna'
        AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid),
  'TK-68 · RN-AUD-02: altas y cierres de franja quedan auditados');

SELECT * FROM finish();
ROLLBACK;
