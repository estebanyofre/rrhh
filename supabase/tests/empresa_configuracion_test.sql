BEGIN;
SELECT plan(13);

-- Escenario autónomo: sin empresas ni catálogos, para probar el alta de la primera.
TRUNCATE public.empresas CASCADE;

INSERT INTO auth.users (id, email) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'empresa-admin@example.invalid'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'empresa-empleado@example.invalid');
INSERT INTO public.usuarios (id, email, perfil_id, activo)
SELECT v.id::uuid, v.email, p.id, true
FROM (VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'empresa-admin@example.invalid', 'ADMIN'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'empresa-empleado@example.invalid', 'EMPLEADO')
) AS v(id, email, perfil)
JOIN public.perfiles p ON p.codigo = v.perfil;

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

-- El alta de la primera empresa exige el permiso de administración.
SELECT set_config('app.usuario_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
SELECT is(
  (SELECT error FROM private.registrar_empresa('X', NULL, NULL, NULL)),
  'AUT-SIN-PERMISO', 'RN-AUT: sin organizacion:administrar no se crea la empresa'
);

SELECT set_config('app.usuario_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT is(
  (SELECT error FROM private.registrar_empresa('Mi empresa S.A.', 'Mi empresa SA', '30712345678', 'Mi empresa')),
  NULL, 'UC-40: un admin crea la primera empresa'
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

-- Una segunda empresa no entra ni con permiso.
SELECT is(
  (SELECT error FROM private.registrar_empresa('Otra S.A.', NULL, NULL, NULL)),
  'ORG-EMPRESA-YA-CONFIGURADA', 'UC-40: se rechaza una segunda empresa'
);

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
SELECT set_config('app.usuario_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ), 'UC-40: el predicado de la política habilita al admin'
);
SELECT set_config('app.usuario_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ), 'RN-AUT: el predicado de la política deja afuera a un empleado'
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
