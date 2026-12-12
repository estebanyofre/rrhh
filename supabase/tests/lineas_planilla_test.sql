BEGIN;
SELECT plan(27);

SELECT has_table('public', 'lineas_planilla', 'UC-30: existen las líneas de planilla');
SELECT has_table('public', 'lineas_conceptos', 'UC-30: existe el desglose de conceptos');

WITH empresa AS (
  INSERT INTO public.empresas (nombre) VALUES ('Prueba líneas UC-30') RETURNING id
)
SELECT set_config('test.empresa_linea', id::text, true) FROM empresa;
WITH unidad AS (
  INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
  VALUES (current_setting('test.empresa_linea')::bigint, 'TEST', 'Unidad de prueba') RETURNING id
)
SELECT set_config('test.unidad_linea', id::text, true) FROM unidad;
WITH periodo AS (
  INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
  VALUES (current_setting('test.empresa_linea')::bigint, 2450, 1, '2450-01-01', '2450-01-31') RETURNING id
)
INSERT INTO public.planillas (periodo_id) SELECT id FROM periodo;
SELECT set_config('test.planilla_linea',
  (SELECT p.id::text FROM public.planillas p JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
   WHERE pe.empresa_id = current_setting('test.empresa_linea')::bigint), true);
SELECT set_config('test.forma_linea',
  (SELECT id::text FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_linea')::bigint ORDER BY id LIMIT 1), true);
WITH empleado AS (
  INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
  SELECT g::text, 'Prueba', 'Línea UC-30', '2020-01-01', current_setting('test.forma_linea')::bigint
  FROM generate_series(10000000, 10001000) g
  WHERE NOT EXISTS (SELECT 1 FROM public.empleados e WHERE e.dni = g::text)
  ORDER BY g LIMIT 1 RETURNING id
)
SELECT set_config('test.empleado_linea', id::text, true) FROM empleado;

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_linea')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000103' THEN 'FINANZAS'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000103',
               '00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000103',
                     '00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_linea')::bigint;

WITH categoria AS (
  INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
  VALUES (current_setting('test.empresa_linea')::bigint, 'PRECIO', 'Categoría de prueba', 'MENSUAL')
  RETURNING id
), precio AS (
  INSERT INTO public.categoria_precios (categoria_id, vigente_desde, importe)
  SELECT id, '2450-01-01', 100 FROM categoria RETURNING id
)
SELECT set_config('test.precio_linea', id::text, true) FROM precio;

SELECT lives_ok(
  $$ INSERT INTO public.lineas_planilla (
       planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
       forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado
     ) VALUES (
       current_setting('test.planilla_linea')::bigint, current_setting('test.empleado_linea')::bigint,
       'PRUEBA', 'Prueba', current_setting('test.unidad_linea')::bigint, 'Unidad de prueba',
       current_setting('test.forma_linea')::bigint, 100, 0, 31, 31, 'BLOQUEADA'
     ) $$,
  'RN-LIQ-19 y ADR 0009: una línea bloqueada admite categoría, precio e importes no calculados nulos'
);
UPDATE public.lineas_planilla SET categoria_precio_id = current_setting('test.precio_linea')::bigint
WHERE empleado_id = current_setting('test.empleado_linea')::bigint;
SELECT throws_ok(
  $$ UPDATE public.categoria_precios SET importe = 150
     WHERE id = current_setting('test.precio_linea')::bigint $$,
  '23514', 'CAT-PRECIO-EN-USO', 'RN-CAT-07: un precio utilizado no se corrige'
);
SELECT throws_ok(
  $$ DELETE FROM public.categoria_precios WHERE id = current_setting('test.precio_linea')::bigint $$,
  '23514', 'CAT-PRECIO-EN-USO', 'RN-CAT-07: un precio utilizado no se borra'
);
SELECT throws_ok(
  $$ UPDATE public.lineas_planilla SET estado = 'OK'
     WHERE empleado_id = current_setting('test.empleado_linea')::bigint $$,
  '23514', NULL, 'ADR 0009: una línea sin datos completos no puede quedar OK'
);
SELECT throws_ok(
  $$ UPDATE public.lineas_planilla SET porcentaje_rd = 40, porcentaje_mt = 40
     WHERE empleado_id = current_setting('test.empleado_linea')::bigint $$,
  '23514', NULL, 'RN-LIQ-02: la forma de pago congelada suma 100 %'
);
SELECT ok(
  (SELECT bool_and(relrowsecurity) FROM pg_class
   WHERE oid IN (to_regclass('public.lineas_planilla'), to_regclass('public.lineas_conceptos')))
  AND NOT has_table_privilege('authenticated', 'public.lineas_planilla', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'public.lineas_planilla', 'INSERT'),
  'UC-30: RLS y revocaciones protegen las líneas y el desglose'
);
SELECT throws_ok(
  $$ INSERT INTO public.lineas_planilla (
       planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
       forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado
     ) VALUES (
       current_setting('test.planilla_linea')::bigint, current_setting('test.empleado_linea')::bigint,
       'PRUEBA', 'Prueba', current_setting('test.unidad_linea')::bigint, 'Unidad de prueba',
       current_setting('test.forma_linea')::bigint, 100, 0, 31, 31, 'BLOQUEADA'
     ) $$,
  '23505', NULL, 'UC-30: un empleado aparece una sola vez en la planilla'
);

SELECT lives_ok(
  $$ INSERT INTO public.lineas_conceptos (linea_planilla_id, tipo, descripcion, importe)
     SELECT id, 'BONIFICACION', 'Ajuste de prueba', 10
     FROM public.lineas_planilla WHERE empleado_id = current_setting('test.empleado_linea')::bigint $$,
  'UC-30: se permite agregar un detalle a una planilla en borrador'
);
SELECT set_config('test.periodo_linea',
  (SELECT periodo_id::text FROM public.planillas WHERE id = current_setting('test.planilla_linea')::bigint), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT throws_ok(
  $$ SELECT private.abrir_borrador_planilla(current_setting('test.periodo_linea')::bigint) $$,
  '42501', 'AUT-SIN-PERMISO', 'UC-30: el empleado no puede abrir el borrador'
);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(
  private.abrir_borrador_planilla(current_setting('test.periodo_linea')::bigint),
  current_setting('test.planilla_linea')::bigint,
  'UC-30: RRHH retoma el mismo borrador'
);
SELECT is(
  private.datos_generacion_planilla(current_setting('test.periodo_linea')::bigint) #>>
    '{anteriores,0,ajustes,0,importeCentavos}',
  '1000',
  'RN-LIQ-22: RRHH recibe el ajuste anterior en centavos'
);
UPDATE public.planillas SET estado = 'ENVIADA_A_FINANZAS'
WHERE id = current_setting('test.planilla_linea')::bigint;
SELECT throws_ok(
  $$ UPDATE public.lineas_planilla SET nombre_completo = 'Modificado'
     WHERE empleado_id = current_setting('test.empleado_linea')::bigint $$,
  '23514', NULL, 'RN-LIQ-24: una línea enviada no se modifica'
);
SELECT throws_ok(
  $$ DELETE FROM public.lineas_conceptos WHERE descripcion = 'Ajuste de prueba' $$,
  '23514', NULL, 'RN-LIQ-24: un detalle de planilla enviada no se borra'
);
SELECT throws_ok(
  $$ INSERT INTO public.lineas_conceptos (linea_planilla_id, tipo, descripcion, importe)
     SELECT id, 'BONIFICACION', 'Otro ajuste', 1
     FROM public.lineas_planilla WHERE empleado_id = current_setting('test.empleado_linea')::bigint $$,
  '23514', NULL, 'RN-LIQ-24: una planilla enviada no admite detalles nuevos'
);

-- Agregar dos escenarios de recibos: otra línea en la misma planilla y una propia en borrador.
UPDATE public.planillas SET estado = 'BORRADOR' WHERE id = current_setting('test.planilla_linea')::bigint;
WITH otra AS (
  INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
  SELECT g::text, 'Otra', 'Línea UC-38', '2020-01-01', current_setting('test.forma_linea')::bigint
  FROM generate_series(10000000, 10001000) g
  WHERE NOT EXISTS (SELECT 1 FROM public.empleados e WHERE e.dni = g::text)
  ORDER BY g LIMIT 1 RETURNING id
)
SELECT set_config('test.otro_empleado_linea', id::text, true) FROM otra;
INSERT INTO public.lineas_planilla (
  planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
  forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado
)
VALUES (current_setting('test.planilla_linea')::bigint, current_setting('test.otro_empleado_linea')::bigint,
  'OTRO', 'Otra línea', current_setting('test.unidad_linea')::bigint, 'Unidad de prueba',
  current_setting('test.forma_linea')::bigint, 100, 0, 31, 31, 'BLOQUEADA');
INSERT INTO public.lineas_conceptos (linea_planilla_id, tipo, descripcion, importe)
SELECT id, 'BONIFICACION', 'Ajuste ajeno', 30 FROM public.lineas_planilla
WHERE empleado_id = current_setting('test.otro_empleado_linea')::bigint;
UPDATE public.planillas SET estado = 'ENVIADA_A_FINANZAS' WHERE id = current_setting('test.planilla_linea')::bigint;

WITH periodo AS (
  INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
  VALUES (current_setting('test.empresa_linea')::bigint, 2450, 2, '2450-02-01', '2450-02-28') RETURNING id
), borrador AS (
  INSERT INTO public.planillas (periodo_id) SELECT id FROM periodo RETURNING id
)
INSERT INTO public.lineas_planilla (
  planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
  forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado
)
SELECT id, current_setting('test.empleado_linea')::bigint, 'BORRADOR', 'Línea no pagada',
  current_setting('test.unidad_linea')::bigint, 'Unidad de prueba',
  current_setting('test.forma_linea')::bigint, 100, 0, 28, 28, 'BLOQUEADA' FROM borrador;

WITH falta AS (
  INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
  SELECT current_setting('test.empleado_linea')::bigint, id, '2450-01-01', '2450-01-01'
  FROM public.tipos_falta WHERE empresa_id = current_setting('test.empresa_linea')::bigint LIMIT 1
  RETURNING id
)
SELECT set_config('test.falta_linea', id::text, true) FROM falta;
SELECT is(private.confirmar_pago_planilla(current_setting('test.periodo_linea')::bigint, '2450-02-01'),
  'AUT-SIN-PERMISO', 'UC-34: RRHH no confirma pagos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.confirmar_pago_planilla(current_setting('test.periodo_linea')::bigint, '2450-02-01'),
  NULL, 'UC-34: Finanzas confirma una enviada');
SELECT is(private.confirmar_pago_planilla(current_setting('test.periodo_linea')::bigint, '2450-02-01'),
  'LIQ-TRANSICION-INVALIDA', 'RN-LIQ-25: el cierre no se repite');
SELECT throws_ok(
  $$ UPDATE public.faltas SET observaciones = 'cambio' WHERE id = current_setting('test.falta_linea')::bigint $$,
  '23514', 'FAL-PERIODO-PAGADO', 'RN-FAL-09: la falta del período pagado no se modifica');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT throws_ok(
  $$ SELECT private.borrar_falta_y_preparar_regeneracion(current_setting('test.falta_linea')::bigint) $$,
  '23514', 'FAL-PERIODO-PAGADO', 'RN-FAL-09: el borrado autorizado tampoco puede cambiar el período pagado');
SELECT is(private.ultimo_dia_periodo_pagado('CATEGORIA', (SELECT categoria_id FROM public.categoria_precios
  WHERE id = current_setting('test.precio_linea')::bigint)), '2450-01-31'::date, 'RN-CAT-08: último día pagado de la empresa');
SELECT is(private.ultimo_dia_periodo_pagado('CONCEPTO', (SELECT min(id) FROM public.conceptos
  WHERE empresa_id = current_setting('test.empresa_linea')::bigint)), '2450-01-31'::date, 'RN-LIQ-05: último día pagado de la empresa');

UPDATE public.empleados SET usuario_id = '00000000-0000-4000-8000-000000000105'
WHERE id = current_setting('test.empleado_linea')::bigint;
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*) FROM private.mis_lineas_pagadas()), 1::bigint,
  'UC-38: el empleado obtiene una línea propia pagada');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT count(*) FROM private.mis_lineas_pagadas()), 0::bigint,
  'UC-38: un jefe sin vínculo no obtiene recibos');
UPDATE public.empleados SET usuario_id = '00000000-0000-4000-8000-000000000104'
WHERE id = current_setting('test.otro_empleado_linea')::bigint;
SELECT is((SELECT count(*) FROM private.mis_lineas_pagadas()), 1::bigint,
  'RN-AUT-08: el jefe vinculado obtiene su recibo aun fuera de sus unidades');
SELECT ok(has_column_privilege('rrhh_app', 'public.lineas_planilla', 'neto_pagar', 'SELECT')
  AND NOT has_column_privilege('rrhh_app', 'public.lineas_planilla', 'cbu', 'SELECT'),
  'UC-38: rrhh_app solo recibe columnas necesarias');

SELECT * FROM finish();
ROLLBACK;
