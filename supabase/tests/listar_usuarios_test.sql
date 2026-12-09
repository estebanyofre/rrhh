BEGIN;
SELECT plan(5);
SELECT ok(has_function_privilege('rrhh_app', 'private.listar_usuarios()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.listar_usuarios()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.listar_usuarios()', 'EXECUTE'),
  'Solo el rol de aplicación tiene acceso al listado desde la aplicación');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT ok(EXISTS (SELECT 1 FROM private.listar_usuarios() WHERE email = 'jefe@rrhh.local'
  AND perfil = 'JEFE_UNIDAD' AND unidades = ARRAY['Depósito']), 'RN-AUT-03: RRHH lista usuarios y alcance');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT ok(EXISTS (SELECT 1 FROM private.listar_usuarios() WHERE perfil = 'ADMIN'), 'ADMIN puede listar usuarios');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT is((SELECT count(*) FROM private.listar_usuarios()), 0::bigint, 'RN-AUT-03: Empleado no lista usuarios');
UPDATE public.usuarios SET activo = false WHERE email = 'rrhh@rrhh.local';
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT is((SELECT count(*) FROM private.listar_usuarios()), 0::bigint, 'RN-AUT-02: usuario inactivo no lista usuarios');
SELECT * FROM finish();
ROLLBACK;
