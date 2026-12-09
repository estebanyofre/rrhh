BEGIN;
SELECT plan(11);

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

SELECT * FROM finish();
ROLLBACK;
