BEGIN;
SELECT plan(16);
INSERT INTO public.empresas (nombre) VALUES ('RN-FAL-03 prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT d.dni, 'Prueba', 'RN-FAL-03', '2020-01-01', f.id
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
CROSS JOIN (VALUES ('00000001'), ('00000002')) d(dni)
WHERE e.nombre = 'RN-FAL-03 prueba' AND f.codigo = 'DEPENDENCIA_100';
-- TK-39: los actores sembrados actuan en la empresa de la prueba; el jefe
-- queda en la unidad FALU de esa empresa.
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'FALU', 'Unidad FALU' FROM public.empresas WHERE nombre = 'RN-FAL-03 prueba';
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'RN-FAL-03 prueba'), u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
                     '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> (SELECT id FROM public.empresas WHERE nombre = 'RN-FAL-03 prueba');
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '00000000-0000-4000-8000-000000000104'::uuid, un.id
FROM public.empresas e
JOIN public.unidades_negocio un ON un.empresa_id = e.id AND un.codigo = 'FALU'
WHERE e.nombre = 'RN-FAL-03 prueba';

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.tipo_falta', (SELECT t.id::text FROM public.tipos_falta t
  JOIN public.empresas e ON e.id = t.empresa_id WHERE e.nombre = 'RN-FAL-03 prueba' AND t.codigo = 'INJUSTIFICADA'), true);
SELECT set_config('test.empleado_falta', (SELECT id::text FROM public.empleados WHERE dni = '00000001'), true);

SELECT is(private.registrar_falta(current_setting('test.empleado_falta')::bigint,
  current_setting('test.tipo_falta')::bigint, '2020-02-01', '2020-02-03'), NULL,
  'UC-17: RRHH registra una falta');
SELECT is(private.registrar_falta(current_setting('test.empleado_falta')::bigint,
  current_setting('test.tipo_falta')::bigint, '2020-02-03', '2020-02-04'), 'FAL-SOLAPADA',
  'RN-FAL-03: el último día del rango también cuenta');
SELECT throws_ok($$ INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
  VALUES (current_setting('test.empleado_falta')::bigint, current_setting('test.tipo_falta')::bigint, '2020-02-02', '2020-02-02') $$,
  '23P01', NULL, 'RN-FAL-03: el motor rechaza incluso una inserción directa');
SELECT is(private.registrar_falta((SELECT id FROM public.empleados WHERE dni = '00000002'),
  current_setting('test.tipo_falta')::bigint, '2020-02-01', '2020-02-03'), NULL,
  'RN-FAL-03: otro empleado puede tener el mismo rango');
SELECT is(jsonb_array_length(private.faltas_del_mes('2020-02-01')), 2,
  'UC-17: RRHH ve ambas faltas del mes');
SELECT is(private.registrar_falta(current_setting('test.empleado_falta')::bigint,
  current_setting('test.tipo_falta')::bigint, '2020-03-01', '2020-02-28'), 'FAL-FECHAS-INVALIDAS',
  'RN-FAL-01: la función valida fechas aun si se invoca directamente');
UPDATE public.empleados SET fecha_egreso = '2020-03-01' WHERE dni = '00000001';
SELECT is(private.registrar_falta(current_setting('test.empleado_falta')::bigint,
  current_setting('test.tipo_falta')::bigint, '2020-03-01', '2020-03-02'), 'FAL-EMPLEADO-INACTIVO',
  'RN-EMP-12: una falta no puede continuar después del egreso');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.registrar_falta(current_setting('test.empleado_falta')::bigint,
  current_setting('test.tipo_falta')::bigint, '2020-02-04', '2020-02-04'), 'AUT-FUERA-DE-ALCANCE',
  'UC-17: el jefe no registra fuera de sus unidades');
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT (SELECT id FROM public.empleados WHERE dni = '00000002'), id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'FALU';
SELECT is(jsonb_array_length(private.faltas_del_mes('2020-02-01')), 1,
  'UC-17: el jefe solo ve la falta del legajo alcanzado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000002'),
  current_setting('test.tipo_falta')::bigint, '2020-02-28', '2020-03-02');
SELECT is(jsonb_array_length(private.faltas_del_mes('2020-03-01')), 1,
  'UC-17: el mes incluye una falta que comenzó en el mes anterior');
SELECT is(jsonb_array_length(private.faltas_del_mes('2020-04-01')), 0,
  'UC-17: el mes no incluye faltas que terminaron antes');
SELECT set_config('test.id_falta_borrar', (SELECT id::text FROM public.faltas
  WHERE empleado_id = current_setting('test.empleado_falta')::bigint), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.borrar_falta(current_setting('test.id_falta_borrar')::bigint)->>'error',
  'AUT-SIN-PERMISO', 'RN-FAL-10: un empleado no puede borrar la falta');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.borrar_falta(current_setting('test.id_falta_borrar')::bigint)->>'error',
  'AUT-FUERA-DE-ALCANCE', 'RN-FAL-10: el jefe no puede borrar fuera de sus unidades');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.borrar_falta(current_setting('test.id_falta_borrar')::bigint)->>'error',
  NULL, 'RN-FAL-10: RRHH puede borrar la falta');
SELECT is((SELECT count(*) FROM public.faltas WHERE id = current_setting('test.id_falta_borrar')::bigint),
  0::bigint, 'RN-FAL-10: se elimina solo la falta solicitada');
SELECT is((SELECT count(*) FROM public.faltas WHERE tipo_falta_id = current_setting('test.tipo_falta')::bigint),
  2::bigint, 'RN-FAL-10: se conservan las otras faltas');
SELECT * FROM finish();
ROLLBACK;
