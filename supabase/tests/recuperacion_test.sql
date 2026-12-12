BEGIN;
SELECT plan(6);
SELECT ok(has_function_privilege('rrhh_app', 'private.correo_para_recuperacion(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.correo_para_recuperacion(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.correo_para_recuperacion(uuid)', 'EXECUTE'),
  'TK-41: solo el rol de aplicación puede resolver el correo de recuperación');

-- RRHH (102) resuelve el correo de un miembro de su empresa activa (jefe, 104).
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT is(private.correo_para_recuperacion('00000000-0000-4000-8000-000000000104'::uuid),
  'jefe@rrhh.local', 'UC-60: RRHH resuelve el correo de un miembro de la empresa activa');

-- El super admin (100) no es miembro de ninguna empresa: no resuelve.
SELECT is(private.correo_para_recuperacion('00000000-0000-4000-8000-000000000100'::uuid),
  NULL::text, 'UC-60 · RN-AUT-04: quien no es miembro de la empresa activa no resuelve');

-- ADMIN (101) tambien resuelve.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(private.correo_para_recuperacion('00000000-0000-4000-8000-000000000104'::uuid),
  'jefe@rrhh.local', 'UC-60: ADMIN resuelve el correo de un miembro');

-- Un empleado (105) sin usuarios:administrar no resuelve nada.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT is(private.correo_para_recuperacion('00000000-0000-4000-8000-000000000104'::uuid),
  NULL::text, 'UC-60 · RN-AUT-03: sin el permiso no resuelve correos');

-- Objetivo con la cuenta global inactiva: resuelve igual (la clave puede
-- cambiarse; el acceso no se reactiva, RN-AUT-15).
UPDATE public.usuarios SET activo = false WHERE email = 'jefe@rrhh.local';
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT is(private.correo_para_recuperacion('00000000-0000-4000-8000-000000000104'::uuid),
  'jefe@rrhh.local', 'UC-60 · RN-AUT-15: el objetivo inactivo resuelve, sin reactivarse');
SELECT * FROM finish();
ROLLBACK;
