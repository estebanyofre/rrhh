BEGIN;
SELECT plan(32);

-- TK-43 (ADR 0016, UC-61 a UC-64): usuarios y membresias de plataforma.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.listar_usuarios_plataforma(bigint)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.listar_unidades_empresa(bigint)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.cambiar_estado_membresia(bigint, uuid, boolean)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.modificar_perfil_y_alcance_plataforma(bigint, uuid, text, bigint[])', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.editar_nombre_usuario(uuid, text, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.correo_para_recuperacion_plataforma(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.listar_usuarios_plataforma(bigint)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.cambiar_estado_membresia(bigint, uuid, boolean)', 'EXECUTE'),
  'TK-43: solo rrhh_app ejecuta las funciones de plataforma'
);

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.unidad1',
  (SELECT min(id)::text FROM public.unidades_negocio
   WHERE empresa_id = current_setting('test.demo1')::bigint), true);
-- La segunda empresa demo no trae unidades: se crea una solo para esta prueba.
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT current_setting('test.demo2')::bigint, 'PLT2', 'Unidad plataforma 2'
WHERE NOT EXISTS (
  SELECT 1 FROM public.unidades_negocio
  WHERE empresa_id = current_setting('test.demo2')::bigint
);
SELECT set_config('test.unidad2',
  (SELECT min(id)::text FROM public.unidades_negocio
   WHERE empresa_id = current_setting('test.demo2')::bigint), true);

-- UC-61: el super admin (100) lista por empresa; el ADMIN de empresa, nada.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  (SELECT count(*) FROM private.listar_usuarios_plataforma(current_setting('test.demo1')::bigint)
   WHERE id = '00000000-0000-4000-8000-000000000104'),
  1::bigint, 'UC-61: el jefe aparece en su empresa');
SELECT is(
  (SELECT count(*) FROM private.listar_usuarios_plataforma(current_setting('test.demo2')::bigint)
   WHERE id = '00000000-0000-4000-8000-000000000104'),
  0::bigint, 'UC-61: el jefe no aparece en la otra empresa');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  (SELECT count(*) FROM private.listar_usuarios_plataforma(NULL)),
  0::bigint, 'UC-61 · RN-AUT-11: sin ser super admin no hay listado');

-- UC-62: estado de la membresia.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  private.cambiar_estado_membresia(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', false),
  NULL, 'UC-62: el super admin desactiva la membresia');
SELECT is(
  (SELECT activo FROM public.empresa_usuarios
   WHERE empresa_id = current_setting('test.demo1')::bigint
     AND usuario_id = '00000000-0000-4000-8000-000000000105'),
  false, 'UC-62: la membresia quedo inactiva');
SELECT is(
  private.cambiar_estado_membresia(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', true),
  NULL, 'UC-62: el super admin reactiva la membresia');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  private.cambiar_estado_membresia(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', false),
  'AUT-SIN-PERMISO', 'UC-62: un ADMIN de empresa no usa la funcion de plataforma');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  private.cambiar_estado_membresia(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000100', false),
  'AUT-SIN-PERMISO', 'RN-AUT-11: no opera sobre otra cuenta de super admin');
SELECT is(
  private.cambiar_estado_membresia(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000106', false),
  'USR-NO-MIEMBRO', 'UC-62: quien no es miembro de esa empresa no se modifica');

-- UC-62: perfil y unidades.
SELECT is(
  private.modificar_perfil_y_alcance_plataforma(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', 'JEFE_UNIDAD', ARRAY[]::bigint[]),
  'USR-JEFE-SIN-UNIDAD', 'UC-62 · RN-AUT-05: un jefe sin unidades se rechaza');
SELECT is(
  private.modificar_perfil_y_alcance_plataforma(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', 'JEFE_UNIDAD',
    ARRAY[current_setting('test.unidad2')::bigint]),
  'AUT-FUERA-DE-ALCANCE', 'UC-62: una unidad de otra empresa queda fuera de alcance');
SELECT is(
  private.modificar_perfil_y_alcance_plataforma(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', 'JEFE_UNIDAD',
    ARRAY[current_setting('test.unidad1')::bigint]),
  NULL, 'UC-62: el super admin pasa a JEFE_UNIDAD con una unidad de esa empresa');
SELECT ok(
  (SELECT p.codigo FROM public.empresa_usuarios m
   JOIN public.perfiles p ON p.id = m.perfil_id
   WHERE m.empresa_id = current_setting('test.demo1')::bigint
     AND m.usuario_id = '00000000-0000-4000-8000-000000000105') = 'JEFE_UNIDAD'
  AND (SELECT count(*) FROM public.usuario_unidad_negocio
       WHERE empresa_id = current_setting('test.demo1')::bigint
         AND usuario_id = '00000000-0000-4000-8000-000000000105') = 1,
  'UC-62: perfil y alcance quedaron guardados en la membresia');
SELECT is(
  private.modificar_perfil_y_alcance_plataforma(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', 'EMPLEADO', ARRAY[]::bigint[]),
  NULL, 'UC-62: vuelve a EMPLEADO');
SELECT ok(
  (SELECT count(*) FROM public.usuario_unidad_negocio
   WHERE empresa_id = current_setting('test.demo1')::bigint
     AND usuario_id = '00000000-0000-4000-8000-000000000105') = 0,
  'UC-62: sin el perfil de jefe, el alcance se vacia');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  private.modificar_perfil_y_alcance_plataforma(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000105', 'EMPLEADO', ARRAY[]::bigint[]),
  'AUT-SIN-PERMISO', 'UC-62: un ADMIN de empresa no usa la funcion de plataforma');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT ok(
  (SELECT count(*) > 0 FROM private.listar_unidades_empresa(current_setting('test.demo1')::bigint)),
  'UC-62: el super admin lista las unidades de una empresa');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  (SELECT count(*) FROM private.listar_unidades_empresa(current_setting('test.demo1')::bigint)),
  0::bigint, 'UC-62: sin ser super admin no hay unidades de plataforma');

-- UC-63: nombre y apellido, identidad global.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  private.editar_nombre_usuario('00000000-0000-4000-8000-000000000105', 'Elena Nueva', 'Vargas Nueva'),
  NULL, 'UC-63: el super admin edita el nombre');
SELECT ok(
  (SELECT nombres || ' ' || apellido FROM public.usuarios
   WHERE id = '00000000-0000-4000-8000-000000000105') = 'Elena Nueva Vargas Nueva',
  'UC-63: el nombre global quedo actualizado');
SELECT is(
  private.editar_nombre_usuario('00000000-0000-4000-8000-000000000105', '  ', 'Vargas'),
  'USR-NOMBRE-VACIO', 'UC-63: un nombre vacio se rechaza');
SELECT is(
  private.editar_nombre_usuario('00000000-0000-4000-8000-000000000100', 'Silvia', 'Perez'),
  'AUT-SIN-PERMISO', 'RN-AUT-11: no edita otra cuenta de super admin');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  private.editar_nombre_usuario('00000000-0000-4000-8000-000000000105', 'Elena', 'Vargas'),
  'AUT-SIN-PERMISO', 'UC-63: un ADMIN de empresa no usa la funcion de plataforma');

-- UC-64: correo de recuperacion resuelto por la base.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  private.correo_para_recuperacion_plataforma('00000000-0000-4000-8000-000000000104'::uuid),
  'jefe@rrhh.local', 'UC-64: el super admin resuelve el correo de un miembro');
SELECT is(
  private.correo_para_recuperacion_plataforma('00000000-0000-4000-8000-000000000100'::uuid),
  NULL::text, 'UC-64 · RN-AUT-11: el objetivo super admin no resuelve');
SELECT is(
  private.correo_para_recuperacion_plataforma('00000000-0000-4000-8000-000000000999'::uuid),
  NULL::text, 'UC-64 · RN-AUT-15: sin membresias no resuelve');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  private.correo_para_recuperacion_plataforma('00000000-0000-4000-8000-000000000104'::uuid),
  NULL::text, 'UC-64: sin ser super admin no resuelve (esa via es UC-60)');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT private.cambiar_estado_membresia(current_setting('test.demo1')::bigint,
  '00000000-0000-4000-8000-000000000104', false);
SELECT is(
  private.correo_para_recuperacion_plataforma('00000000-0000-4000-8000-000000000104'::uuid),
  'jefe@rrhh.local', 'UC-64 · RN-AUT-15: el miembro inactivo resuelve, sin reactivarse');

-- UC-62: cancelar una invitacion pendiente (funcion existente, via super admin).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.demo2')::bigint, '00000000-0000-4000-8000-000000000105', id, true, 'PENDIENTE'
FROM public.perfiles WHERE codigo = 'EMPLEADO';
SELECT is(
  private.cancelar_membresia_pendiente(current_setting('test.demo2')::bigint,
    '00000000-0000-4000-8000-000000000105'),
  NULL, 'UC-62: el super admin cancela la invitacion pendiente');
SELECT is(
  private.cancelar_membresia_pendiente(current_setting('test.demo2')::bigint,
    '00000000-0000-4000-8000-000000000105'),
  'USR-SIN-INVITACION', 'UC-62: cancelada, ya no hay invitacion pendiente');
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.demo1')::bigint, '00000000-0000-4000-8000-000000000106', id, true, 'PENDIENTE'
FROM public.perfiles WHERE codigo = 'EMPLEADO';
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.cancelar_membresia_pendiente(current_setting('test.demo1')::bigint,
    '00000000-0000-4000-8000-000000000106'),
  'AUT-SIN-PERMISO', 'UC-62: RRHH sin ser ADMIN no cancela desde su empresa');

SELECT * FROM finish();
ROLLBACK;
