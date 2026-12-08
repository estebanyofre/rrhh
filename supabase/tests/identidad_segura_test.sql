BEGIN;
SELECT plan(10);

SELECT has_table('public', 'perfiles', 'existe el catálogo de perfiles');
SELECT has_table('public', 'permisos', 'existe el catálogo de permisos');
SELECT has_table('public', 'perfil_permisos', 'existe la matriz de permisos');
SELECT has_table('public', 'usuarios', 'existen usuarios vinculados a Auth');
SELECT has_table('public', 'usuario_unidad_negocio', 'existen asignaciones de alcance');
SELECT ok(
  (SELECT count(*) = 5 AND bool_and(c.relrowsecurity) FROM pg_class c
   WHERE c.oid IN (to_regclass('public.perfiles'), to_regclass('public.permisos'),
     to_regclass('public.perfil_permisos'), to_regclass('public.usuarios'),
     to_regclass('public.usuario_unidad_negocio'))),
  'RLS está activa en todas las tablas de identidad'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.usuarios', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.usuarios', 'SELECT'),
  'la API no puede leer usuarios'
);
SELECT ok(
  NOT has_table_privilege('rrhh_app', 'public.usuarios', 'SELECT'),
  'el rol de aplicación no lee usuarios sin política autorizada'
);
SELECT ok(
  EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.usuarios'::regclass
    AND confrelid = 'auth.users'::regclass AND contype = 'f' AND confdeltype = 'c'),
  'el usuario está vinculado a Auth con borrado en cascada'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.perfil_permisos', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.usuario_unidad_negocio', 'UPDATE'),
  'la API no puede cambiar permisos ni alcance'
);

SELECT * FROM finish();
ROLLBACK;
