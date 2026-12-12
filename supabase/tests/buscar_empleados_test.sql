BEGIN;
SELECT plan(15);
INSERT INTO public.empresas (nombre) VALUES ('M1.1 buscador');
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'M11U', 'Unidad M11' FROM public.empresas WHERE nombre = 'M1.1 buscador';

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, u.id, p.id, true, 'ACTIVA'
FROM public.empresas e
JOIN public.usuarios u ON u.id IN (
  '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
  '00000000-0000-4000-8000-000000000105')
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE e.nombre = 'M1.1 buscador'
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN (
  '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
  '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> (SELECT id FROM public.empresas WHERE nombre = 'M1.1 buscador');
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '00000000-0000-4000-8000-000000000104'::uuid, un.id
FROM public.empresas e
JOIN public.unidades_negocio un ON un.empresa_id = e.id AND un.codigo = 'M11U'
WHERE e.nombre = 'M1.1 buscador';
INSERT INTO public.empleados (legajo, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT v.legajo, v.dni, v.nombres, v.apellido, '2020-01-01', f.id
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
CROSS JOIN (VALUES
  ('M11-0042', '84100001', 'María José', 'Ríos'),
  ('M11-0043', '84100002', 'Bruno', 'Ríos'),
  ('M11-9001', '84100003', 'Carla', 'Mendez'),
  ('M11-9005', '84100004', 'Uno', 'Listado'),
  ('M11-9006', '84100005', 'Dos', 'Listado'),
  ('M11-9007', '84100006', 'Tres', 'Listado')
) v(legajo, dni, nombres, apellido)
WHERE e.nombre = 'M1.1 buscador' AND f.codigo = 'DEPENDENCIA_100';
-- Un legajo ya vinculado a un usuario: no debe aparecer para invitar.
INSERT INTO public.empleados (legajo, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT 'M11-9002', '84100007', 'Dario', 'Vinculado', '2020-01-01', f.id, '00000000-0000-4000-8000-000000000105'::uuid
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'M1.1 buscador' AND f.codigo = 'DEPENDENCIA_100';
-- Solo María José está en la unidad del jefe de prueba (…104).
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT (SELECT id FROM public.empleados WHERE legajo = 'M11-0042'), id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'M11U';

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('maria', 'faltas', 1, 10)), 1::bigint,
  'M1.1: sin tilde encuentra el nombre con tilde');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('RIOS', 'faltas', 1, 10)), 2::bigint,
  'M1.1: parcial insensible a mayúsculas en el apellido');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('0042', 'faltas', 1, 10)), 1::bigint,
  'M1.1: parcial del número de legajo conserva ceros y prefijo');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('mendez', 'faltas', 1, 10)), 1::bigint,
  'M1.1: RRHH encuentra cualquier legajo para registrar una falta');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('listado', 'faltas', 1, 2)), 2::bigint,
  'M1.1: la primera página trae el tamaño pedido');
SELECT is((SELECT max(total) FROM private.buscar_empleados_para_seleccion('listado', 'faltas', 1, 2)), 3::bigint,
  'M1.1: el total cuenta todas las coincidencias, no solo la página');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('listado', 'faltas', 2, 2)), 1::bigint,
  'M1.1: la segunda página trae el resto');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('rios', 'faltas', 1, 10)), 1::bigint,
  'M1.1 · RN-AUT-04: el jefe solo encuentra legajos de su unidad');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('mendez', 'faltas', 1, 10)), 0::bigint,
  'M1.1 · RN-AUT-04: el jefe no encuentra un legajo ajeno aunque adivine el apellido');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('rios', 'sanciones', 1, 10)), 1::bigint,
  'M1.1 · RN-AUT-04: el jefe también encuentra solo su unidad para sancionar');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('maria', 'invitacion', 1, 10)), 0::bigint,
  'M1.1 · RN-AUT-03: el jefe no busca legajos para invitar');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('vinculado', 'invitacion', 1, 10)), 0::bigint,
  'M1.1: la invitación solo muestra legajos sin usuario vinculado');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('maria', 'invitacion', 1, 10)), 1::bigint,
  'M1.1: la invitación muestra legajos vinculables');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('rios', 'faltas', 1, 10)), 0::bigint,
  'M1.1 · RN-AUT-03: sin el permiso del formulario no se encuentra ningún legajo');
SELECT is((SELECT count(*) FROM private.buscar_empleados_para_seleccion('vinculado', 'vacaciones', 1, 10)), 1::bigint,
  'M1.1 · RN-AUT-04: en vacaciones el empleado solo se encuentra a sí mismo');
SELECT * FROM finish();
ROLLBACK;
