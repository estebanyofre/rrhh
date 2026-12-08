BEGIN;
SELECT plan(10);

SELECT has_table('public', 'empresas', 'existe la tabla empresas');
SELECT has_table('public', 'unidades_negocio', 'existe la tabla unidades de negocio');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.empresas'::regclass), 'RLS activa en empresas');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.unidades_negocio'::regclass), 'RLS activa en unidades');
SELECT ok(NOT has_table_privilege('anon', 'public.empresas', 'SELECT'), 'anon no lee empresas');
SELECT ok(NOT has_table_privilege('authenticated', 'public.empresas', 'SELECT'), 'authenticated no lee empresas');
SELECT ok(NOT has_table_privilege('anon', 'public.unidades_negocio', 'SELECT'), 'anon no lee unidades');
SELECT ok(NOT has_table_privilege('authenticated', 'public.unidades_negocio', 'SELECT'), 'authenticated no lee unidades');
SELECT ok(NOT has_function_privilege('anon', 'private.usuario_activo()', 'EXECUTE'), 'anon no ejecuta función privada');
SELECT ok(NOT has_function_privilege('authenticated', 'private.usuario_activo()', 'EXECUTE'), 'authenticated no ejecuta función privada');

SELECT * FROM finish();
ROLLBACK;
