BEGIN;
SELECT plan(8);

SELECT has_role('rrhh_app', 'existe el rol de aplicación');
SELECT ok(
  coalesce((SELECT NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb
    FROM pg_roles WHERE rolname = 'rrhh_app'), false),
  'el rol no es superusuario ni puede omitir RLS o crear roles y bases'
);
SELECT ok(
  coalesce((SELECT NOT rolcanlogin FROM pg_roles WHERE rolname = 'rrhh_app'), false),
  'el rol no admite conexión mientras no se configure una credencial'
);
SELECT ok(
  coalesce((SELECT bool_and(c.relowner <> r.oid)
    FROM pg_class c CROSS JOIN pg_roles r
    WHERE r.rolname = 'rrhh_app' AND c.oid IN ('public.empresas'::regclass, 'public.unidades_negocio'::regclass)), false),
  'el rol no es dueño de las tablas de organización'
);
SELECT ok(
  coalesce((SELECT NOT pg_has_role('anon', oid, 'MEMBER') AND NOT pg_has_role('authenticated', oid, 'MEMBER')
    FROM pg_roles WHERE rolname = 'rrhh_app'), false),
  'los roles de la API no heredan el rol de aplicación'
);

SELECT ok(has_table_privilege('rrhh_app', 'public.empresas', 'SELECT'), 'el rol puede consultar empresas sujeto a RLS');
SELECT ok(has_table_privilege('rrhh_app', 'public.unidades_negocio', 'SELECT'), 'el rol puede consultar unidades sujeto a RLS');
SELECT ok(NOT has_table_privilege('rrhh_app', 'public.empresas', 'INSERT'), 'el rol no puede crear empresas');

SELECT * FROM finish();
ROLLBACK;
