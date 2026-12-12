BEGIN;
SELECT plan(8);

-- TK-67: empresa, categoría mensual y empleado de prueba (vigentes desde 2020
-- para que la lectura del período, anclada a hoy, los encuentre).
INSERT INTO public.empresas (nombre) VALUES ('TK67 integración HE');
SELECT set_config('test.empresa_he67', (SELECT id::text FROM public.empresas WHERE nombre = 'TK67 integración HE'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_he67')::bigint, 'TK67I', 'Mensual integración HE', 'MENSUAL';
SELECT set_config('test.cat_he67', (SELECT id::text FROM public.categorias WHERE codigo = 'TK67I'), true);
INSERT INTO public.categoria_precios (categoria_id, importe, vigente_desde)
SELECT current_setting('test.cat_he67')::bigint, 100000, '2020-01-01';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99124067', 'Integración', 'HE67', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_he67')::bigint LIMIT 1;
SELECT set_config('test.emp_he67', (SELECT id::text FROM public.empleados WHERE dni = '99124067'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.empresa_he67')::bigint, 'HE67U', 'Unidad HE67');
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT current_setting('test.emp_he67')::bigint, id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'HE67U';
INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
VALUES (current_setting('test.emp_he67')::bigint, current_setting('test.cat_he67')::bigint, '2020-01-01');
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_he67')::bigint, 2099, 1, '2099-01-01', '2099-01-31');
SELECT set_config('test.periodo_he67',
  (SELECT id::text FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1
    AND empresa_id = current_setting('test.empresa_he67')::bigint), true);
INSERT INTO public.cargas_horarias (empleado_id, periodo_id, horas, origen)
VALUES (current_setting('test.emp_he67')::bigint, current_setting('test.periodo_he67')::bigint, 160, 'HORARIO');
INSERT INTO public.horas_adicionales (empleado_id, fecha, modo, tramo_desde, tramo_hasta, motivo)
VALUES (current_setting('test.emp_he67')::bigint, '2099-01-05', 'TRAMO', 1020, 1140, 'Hora extra de prueba');

-- TK-39: los actores sembrados actúan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_he67')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_he67')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_he67'), true);

-- TK-67: la configuración diaria se guarda (212000) ...
SELECT is(private.guardar_hora_extra_categoria(current_setting('test.cat_he67')::bigint,
    'DIARIO'::public.horas_extra_alcance, 480, 200, '2026-12-01'::date, 'Integración'),
  NULL, 'TK-67: RRHH guarda la configuración diaria de la categoría');

-- ... y la lectura de Horas trabajadas la expone con la categoría y el
-- precio mensual (213000).
SELECT is(
  (SELECT f->'horasExtraConfiguracion'->>'alcance' FROM jsonb_array_elements(private.datos_horas_periodo(2099, 1)) f
   WHERE (f->>'empleadoId')::bigint = current_setting('test.emp_he67')::bigint),
  'DIARIO', 'TK-67: datos_horas_periodo expone la configuración vigente');
SELECT is(
  (SELECT f->'horasExtraConfiguracion'->>'umbralMinutos' FROM jsonb_array_elements(private.datos_horas_periodo(2099, 1)) f
   WHERE (f->>'empleadoId')::bigint = current_setting('test.emp_he67')::bigint),
  '480', 'TK-67: datos_horas_periodo expone el umbral en minutos');
SELECT is(
  (SELECT (f->>'precioMensualCentavos')::bigint FROM jsonb_array_elements(private.datos_horas_periodo(2099, 1)) f
   WHERE (f->>'empleadoId')::bigint = current_setting('test.emp_he67')::bigint),
  10000000::bigint, 'TK-67: datos_horas_periodo expone el precio mensual en centavos');

-- TK-67: la generación lee configuración, adicionales y recargos (213000).
SELECT is(
  (SELECT e->'configuracion'->>'alcance' FROM jsonb_array_elements(
     (private.datos_horas_extra_generacion(current_setting('test.periodo_he67')::bigint)->'empleados')) e
   WHERE (e->>'empleadoId')::bigint = current_setting('test.emp_he67')::bigint),
  'DIARIO', 'TK-67: datos_horas_extra_generacion expone la configuración vigente');
SELECT is(
  (SELECT e->'adicionales'->0->'tramo'->>'desde' FROM jsonb_array_elements(
     (private.datos_horas_extra_generacion(current_setting('test.periodo_he67')::bigint)->'empleados')) e
   WHERE (e->>'empleadoId')::bigint = current_setting('test.emp_he67')::bigint),
  '1020', 'TK-67: datos_horas_extra_generacion expone el adicional con tramo');
SELECT is(
  (SELECT count(*) FROM jsonb_array_elements(
     (private.datos_horas_extra_generacion(current_setting('test.periodo_he67')::bigint)->'recargos')) r
   WHERE r->>'tipo' = 'HABIL' AND (r->>'milesimas')::int = 50000),
  1::bigint, 'TK-67: datos_horas_extra_generacion expone los recargos vigentes');

-- TK-67 · RN-AUT-03: sin planilla:generar no hay datos de generación.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(jsonb_array_length(private.datos_horas_extra_generacion(current_setting('test.periodo_he67')::bigint)->'empleados'),
  0, 'TK-67 · RN-AUT-03: sin permiso de generación no hay filas');

SELECT * FROM finish();
ROLLBACK;
