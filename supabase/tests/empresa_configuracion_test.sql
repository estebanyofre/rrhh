BEGIN;
SELECT plan(14);

-- Escenario autónomo: sin empresas ni catálogos, para probar el alta de la primera.
TRUNCATE public.empresas CASCADE;

INSERT INTO auth.users (id, email) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'empresa-admin@example.invalid'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'empresa-empleado@example.invalid');
-- TK-39: 'aaaaaaaa' es el super admin de plataforma (sin membresia);
-- 'bbbbbbbb' arranca sin membresia y despues recibe la de ADMIN de la empresa.
INSERT INTO public.usuarios (id, email, es_super_admin, activo) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'empresa-admin@example.invalid', true, true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'empresa-empleado@example.invalid', false, true);

SELECT ok(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'empresas' AND column_name = 'nombre_fantasia'
  ), 'UC-40: la empresa guarda su nombre de fantasía'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'empresas' AND column_name = 'logo_path'
  ), 'UC-40: la empresa guarda la ruta de su logo'
);

-- TK-39: el alta de empresas es solo del super admin de plataforma (UC-53).
SELECT set_config('app.usuario_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
SELECT is(
  (SELECT error FROM private.registrar_empresa('X', NULL, NULL, NULL)),
  'AUT-SIN-PERMISO', 'TK-39: sin ser super admin no se crea la empresa'
);

SELECT set_config('app.usuario_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT is(
  (SELECT error FROM private.registrar_empresa_de_plataforma('Mi empresa S.A.', 'Mi empresa SA', '30712345678', 'Mi empresa')),
  NULL, 'UC-53: el super admin crea la primera empresa'
);
SELECT is((SELECT count(*) FROM public.empresas), 1::bigint, 'UC-40: queda exactamente una empresa');
SELECT is(
  (SELECT count(*) FROM public.formas_pago WHERE empresa_id = (SELECT id FROM public.empresas)),
  3::bigint, 'El alta por función dispara el catálogo inicial de formas de pago'
);
SELECT is(
  (SELECT nombre_fantasia FROM public.empresas WHERE nombre = 'Mi empresa S.A.'),
  'Mi empresa', 'UC-40: el nombre de fantasía queda guardado'
);

-- TK-39 (reemplaza RN-ORG-08): el super admin crea una segunda empresa.
SELECT is(
  (SELECT error FROM private.registrar_empresa_de_plataforma('Otra S.A.', NULL, NULL, NULL)),
  NULL, 'TK-39: el super admin crea una segunda empresa'
);
SELECT is((SELECT count(*) FROM public.empresas), 2::bigint, 'TK-39: quedan dos empresas');

-- El ADMIN de la primera empresa queda como miembro suyo para UC-40.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', p.id, true, 'ACTIVA'
FROM public.empresas e JOIN public.perfiles p ON p.codigo = 'ADMIN'
WHERE e.nombre = 'Mi empresa S.A.';

-- La edición va por una política RLS con el permiso de administración.
-- El entorno de pgTAP no puede SET ROLE, así que se verifica la política en el
-- catálogo y su predicado con el contexto de cada usuario; el comportamiento
-- completo queda probado en tests/integration/rls-organizacion.sql.
SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polname = 'empresas_edicion' AND polrelid = 'public.empresas'::regclass AND polcmd = 'w'
      AND 'rrhh_app'::regrole = ANY (polroles)
  ), 'UC-40: la política empresas_edicion protege la edición para rrhh_app'
);
SELECT set_config('app.usuario_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
SELECT set_config('app.empresa_id',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Mi empresa S.A.'), true);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ), 'UC-40: el predicado de la política habilita al admin de la empresa'
);
SELECT set_config('app.usuario_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ), 'TK-39: el super admin no tiene permisos de empresa (RN-AUT-12)'
);
SELECT set_config('app.usuario_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT ok(
  has_column_privilege('rrhh_app', 'public.empresas', 'nombre_fantasia', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'public.empresas', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.empresas', 'SELECT'),
  'El rol de aplicación edita por grant y crea por función, nunca inserta directo'
);
SELECT is(
  (SELECT public FROM storage.buckets WHERE id = 'empresa-logo'),
  false, 'UC-40: el bucket del logo es privado'
);

SELECT * FROM finish();
ROLLBACK;
