BEGIN;
SELECT plan(21);

-- TK-39 (ADR 0015): membresias, empresa activa, super admin de plataforma.
SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);

-- RN-AUT-11: el super admin no puede ser miembro de ninguna empresa.
SELECT throws_ok(
  $$ INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
     SELECT current_setting('test.demo1')::bigint, '00000000-0000-4000-8000-000000000100',
       id, true, 'ACTIVA' FROM public.perfiles WHERE codigo = 'ADMIN' $$,
  '23514', 'PLT-SUPERADMIN-SIN-MEMBRESIA', 'RN-AUT-11: el super admin no admite membresias'
);

-- RN-AUT-10/12: el contexto es el de la membresia de la empresa activa.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is((SELECT perfil FROM private.contexto_usuario()), 'ADMIN',
  'RN-AUT-10: en su empresa, el contexto es el del ADMIN de esa empresa');
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT is((SELECT perfil FROM private.contexto_usuario()), 'ADMIN',
  'RN-AUT-12: pedida una empresa sin membresia, resuelve su unica empresa');
SELECT is(private.empresa_activa_id(), current_setting('test.demo1')::bigint,
  'RN-AUT-12: la empresa resuelta es la de su membresia');
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- UC-53: solo el super admin crea empresas (con su catalogo inicial).
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000100', true);
SELECT is(
  (SELECT error FROM private.registrar_empresa_de_plataforma('Plataforma X', NULL, NULL, NULL)),
  NULL, 'UC-53: el super admin crea una empresa');
SELECT set_config('test.empresa_x',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Plataforma X'), true);
SELECT is(
  (SELECT count(*) FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_x')::bigint),
  3::bigint, 'UC-53: la empresa nueva trae sus formas de pago iniciales');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT is(
  (SELECT error FROM private.registrar_empresa_de_plataforma('Intrusa', NULL, NULL, NULL)),
  'AUT-SIN-PERMISO', 'UC-53: un ADMIN de empresa no crea empresas');

-- UC-53/58: primer administrador existente mediante membresia PENDIENTE.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000100', true);
SELECT is(
  private.invitar_primer_admin_existente(
    current_setting('test.empresa_x')::bigint, 'empleado@rrhh.local'),
  NULL, 'UC-53: se invita al primer administrador que ya existe');
SELECT is(
  (SELECT estado::text FROM public.empresa_usuarios
   WHERE empresa_id = current_setting('test.empresa_x')::bigint
     AND usuario_id = '00000000-0000-4000-8000-000000000105'),
  'PENDIENTE', 'UC-58: la membresia del existente nace pendiente');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_x'), true);
SELECT is((SELECT perfil FROM private.contexto_usuario()), 'EMPLEADO',
  'RN-AUT-13: pendiente de aceptar no hay acceso a esa empresa; sigue en la suya');
SELECT is(private.aceptar_membresia(current_setting('test.empresa_x')::bigint), NULL,
  'UC-58: el invitado acepta');
SELECT is((SELECT perfil FROM private.contexto_usuario()), 'ADMIN',
  'UC-58: aceptada, la membresia es ADMIN de esa empresa');

-- RN-AUT-04: con sesion en X no se lee un legajo de la demo.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.demo1')::bigint, '88000001', 'Ajena', 'Demo', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint LIMIT 1;
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_x'), true);
SELECT ok(
  NOT private.puede_leer_empleado(
    (SELECT id FROM public.empleados WHERE dni = '88000001'),
    (SELECT usuario_id FROM public.empleados WHERE dni = '88000001')),
  'RN-AUT-04: un legajo de otra empresa queda fuera de alcance'
);

-- UC-56/57: suspender corta el contexto; estadisticas solo para el super admin.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000100', true);
SELECT is(private.cambiar_activa_empresa(current_setting('test.empresa_x')::bigint, false), NULL,
  'UC-56: el super admin suspende la empresa');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_x'), true);
SELECT is(private.empresa_activa_id(), current_setting('test.demo1')::bigint,
  'RN-AUT-14: suspendida, la empresa pedida no resuelve; queda la otra membresia');
SELECT is((SELECT perfil FROM private.contexto_usuario()), 'EMPLEADO',
  'RN-AUT-14: suspendida, no se conserva el perfil de esa empresa');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*) FROM private.estadisticas_plataforma()), 0::bigint,
  'UC-57: sin ser super admin no hay estadisticas');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000100', true);
SELECT is(
  (SELECT activa FROM private.listar_empresas_plataforma()
   WHERE id = current_setting('test.empresa_x')::bigint),
  false, 'UC-56: la empresa suspendida se ve en el listado de plataforma');

-- UC-54: un ADMIN de empresa invita a un usuario existente de otra empresa.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.registrar_invitacion_existente('admin2@rrhh.local', 'EMPLEADO', ARRAY[]::bigint[], NULL::bigint),
  NULL, 'UC-54: el ADMIN invita al usuario existente de la segunda empresa');
SELECT is(
  (SELECT estado::text FROM public.empresa_usuarios eu
   WHERE eu.empresa_id = current_setting('test.demo1')::bigint
     AND eu.usuario_id = '00000000-0000-4000-8000-000000000106'),
  'PENDIENTE', 'UC-54: queda pendiente en la empresa que invita');
SELECT is(
  private.registrar_invitacion_existente('admin2@rrhh.local', 'EMPLEADO', ARRAY[]::bigint[], NULL::bigint),
  'USR-YA-ES-MIEMBRO', 'UC-54: reinvitarlo devuelve membresía existente');

SELECT * FROM finish();
ROLLBACK;
