BEGIN;
SELECT plan(8);
INSERT INTO public.empresas (nombre) VALUES ('TK-45 prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT d.dni, 'Prueba', 'TK-45', '2020-01-01', f.id
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
CROSS JOIN (VALUES ('00000045'), ('00000046')) d(dni)
WHERE e.nombre = 'TK-45 prueba' AND f.codigo = 'DEPENDENCIA_100';
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'TK45U', 'Unidad TK45' FROM public.empresas WHERE nombre = 'TK-45 prueba';
-- TK-45: los actores sembrados actuan en la empresa de la prueba; la empresa
-- activa se fija en cada asercion (hay membresias demo de los mismos usuarios).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'TK-45 prueba'), u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000101' THEN 'ADMIN'
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000103' THEN 'FINANZAS'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102',
               '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000104',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '00000000-0000-4000-8000-000000000104'::uuid, un.id
FROM public.empresas e
JOIN public.unidades_negocio un ON un.empresa_id = e.id AND un.codigo = 'TK45U'
WHERE e.nombre = 'TK-45 prueba';
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT (SELECT id FROM public.empleados WHERE dni = '00000045'), id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'TK45U';
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
SELECT e.id, t.id, '2020-02-01', '2020-02-02'
FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'INJUSTIFICADA'
WHERE e.dni = '00000045';
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
SELECT e.id, t.id, '2020-02-01', '2020-02-01'
FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'INJUSTIFICADA'
WHERE e.dni = '00000046';
SELECT set_config('test.empresa_tk45', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-45 prueba'), true);
SELECT set_config('test.falta_tk45', (SELECT f.id::text FROM public.faltas f
  JOIN public.empleados e ON e.id = f.empleado_id WHERE e.dni = '00000045'), true);
SELECT set_config('test.falta_ajena_tk45', (SELECT f.id::text FROM public.faltas f
  JOIN public.empleados e ON e.id = f.empleado_id WHERE e.dni = '00000046'), true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk45'), true);

-- UC-19: ADMIN tiene faltas:revisar (matriz, docs/04 §3.2) y alcance de toda
-- la empresa; el detalle de revision no debe omitirlo.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  1::bigint, 'TK-45 · UC-19: ADMIN ve el detalle de una falta de su empresa');
SELECT is((SELECT empleado FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  'TK-45 Prueba', 'TK-45 · UC-19: el detalle de ADMIN trae al empleado de la falta');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  1::bigint, 'UC-19: RRHH sigue viendo el detalle');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  1::bigint, 'UC-19: el jefe ve el detalle dentro de su unidad');
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_ajena_tk45')::bigint)),
  0::bigint, 'UC-19 · RN-FAL-06: el jefe no ve el detalle fuera de su unidad');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  0::bigint, 'UC-19: FINANZAS sin faltas:revisar no ve el detalle');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  0::bigint, 'UC-19: un EMPLEADO ajeno no ve el detalle de revision');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('app.empresa_id', (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT is((SELECT count(*) FROM private.detalle_revision_falta(current_setting('test.falta_tk45')::bigint)),
  0::bigint, 'TK-45 · RN-AUT-04: ADMIN de otra empresa activa no ve la falta');
SELECT * FROM finish();
ROLLBACK;
