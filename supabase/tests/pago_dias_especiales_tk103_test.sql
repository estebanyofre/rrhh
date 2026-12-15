BEGIN;
SELECT plan(19);

-- TK-103: empresa (el trigger siembra los cuatro porcentajes iniciales),
-- empleado activo y actores sembrados en la empresa de la prueba.
INSERT INTO public.empresas (nombre) VALUES ('TK103 pago días especiales');
SELECT set_config('test.empresa_tk103', (SELECT id::text FROM public.empresas WHERE nombre = 'TK103 pago días especiales'), true);

INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_tk103')::bigint, 'TK103', 'Mensual TK103', 'MENSUAL';
SELECT set_config('test.cat_tk103', (SELECT id::text FROM public.categorias WHERE codigo = 'TK103'), true);
INSERT INTO public.categoria_precios (categoria_id, importe, vigente_desde)
SELECT current_setting('test.cat_tk103')::bigint, 96000, '2020-01-01';
INSERT INTO public.categoria_horas_extra (categoria_id, alcance, umbral_minutos, divisor_horas, vigente_desde)
SELECT current_setting('test.cat_tk103')::bigint, 'DIARIO', 480, 200, '2020-01-01';
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk103')::bigint, '99103001', 'Activo', 'Pago TK103', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk103')::bigint LIMIT 1;
SELECT set_config('test.emp_tk103', (SELECT id::text FROM public.empleados WHERE dni = '99103001'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.empresa_tk103')::bigint, 'TK103U', 'Unidad TK103');
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT current_setting('test.emp_tk103')::bigint, id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'TK103U';
INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
VALUES (current_setting('test.emp_tk103')::bigint, current_setting('test.cat_tk103')::bigint, '2020-01-01');
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_tk103')::bigint, 2099, 1, '2099-01-01', '2099-01-31');
SELECT set_config('test.periodo_tk103',
  (SELECT id::text FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1
    AND empresa_id = current_setting('test.empresa_tk103')::bigint), true);

INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk103')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk103')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk103'), true);

-- TK-103 · RN-LIQ-51: la empresa nace con los cuatro casos sembrados.
SELECT is(
  (SELECT count(*) FROM public.porcentajes_dias_especiales
    WHERE empresa_id = current_setting('test.empresa_tk103')::bigint)::text,
  '4', 'TK-103 · RN-LIQ-51: al crear la empresa se siembran los cuatro casos');

-- TK-103 · RN-LIQ-51 (UC-101): guardar cierra la vigente el día previo y abre la nueva.
SELECT is(private.guardar_porcentaje_dia_especial(current_setting('test.empresa_tk103')::bigint,
    'FERIADO_TRABAJADO'::public.dia_especial_caso, 150000, '2027-01-01'::date, 'Validado por el contador'),
  NULL, 'TK-103 · UC-101: RRHH guarda un porcentaje nuevo con vigencia');
SELECT is(
  (SELECT vigente_hasta::text FROM public.porcentajes_dias_especiales
    WHERE empresa_id = current_setting('test.empresa_tk103')::bigint
      AND caso = 'FERIADO_TRABAJADO' AND tasa_milesimas = 100000),
  '2026-12-31', 'TK-103 · RN-LIQ-51: la vigencia anterior queda cerrada el día previo');
SELECT is(private.guardar_porcentaje_dia_especial(current_setting('test.empresa_tk103')::bigint,
    'FERIADO_TRABAJADO'::public.dia_especial_caso, 100000, '2020-01-01'::date, NULL),
  'FER-PAGO-VIGENCIA-SOLAPADA', 'TK-103 · RN-LIQ-51: una vigencia solapada se rechaza');
SELECT is(private.guardar_porcentaje_dia_especial(current_setting('test.empresa_tk103')::bigint,
    'FERIADO_TRABAJADO'::public.dia_especial_caso, 200001, '2028-01-01'::date, NULL),
  'FER-PAGO-PORCENTAJE-INVALIDO', 'TK-103 · RN-LIQ-51: el porcentaje fuera de rango se rechaza');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_porcentaje_dia_especial(current_setting('test.empresa_tk103')::bigint,
    'FERIADO_TRABAJADO'::public.dia_especial_caso, 100000, '2028-01-01'::date, NULL),
  'AUT-SIN-PERMISO', 'TK-103 · RN-AUT-03: sin conceptos:administrar no se configuran porcentajes');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(
      private.porcentajes_dias_especiales(current_setting('test.empresa_tk103')::bigint)) p
      WHERE p->>'caso' = 'FERIADO_TRABAJADO' $$,
  $$ VALUES (2::bigint) $$,
  'TK-103 · RN-LIQ-51: el historial conserva la vigencia cerrada y la abierta');

-- TK-103 · RN-LIQ-54 (UC-75 extendido): la marca paga-si-no-trabaja solo vale en un día no laborable.
SELECT is(private.guardar_calendario_empresa('2099-01-05'::date, 'Puente TK103',
    'DIA_NO_LABORABLE'::public.calendario_tipo, true),
  NULL, 'TK-103 · RN-LIQ-54: RRHH carga el día no laborable con la marca de pago');
SELECT is(
  (SELECT d->>'pagaSiNoTrabaja' FROM jsonb_array_elements(
     private.consultar_calendario_empresa('2099-01-01'::date, '2099-01-31'::date)) d
   WHERE d->>'fecha' = '2099-01-05'),
  'true', 'TK-103 · RN-LIQ-54: la consulta del calendario expone la marca');
SELECT is(private.guardar_calendario_empresa('2099-01-06'::date, 'Feriado TK103',
    'FERIADO_NACIONAL'::public.calendario_tipo, true),
  'FER-CALENDARIO-PAGA-INVALIDA', 'TK-103 · RN-LIQ-54: un feriado nacional no admite la marca');

-- TK-103 · UC-102: importar inserta solo los días que no existen, y reimportar no duplica.
SELECT is(
  (SELECT insertados FROM private.importar_dias_calendario(
    '[{"fecha":"2099-01-05","nombre":"Puente TK103","tipo":"DIA_NO_LABORABLE"},
      {"fecha":"2099-01-07","nombre":"Importado TK103","tipo":"FERIADO_NACIONAL"}]'::jsonb)),
  1::bigint, 'TK-103 · UC-102: la importación saltea la fecha ya cargada');
SELECT is(
  (SELECT insertados FROM private.importar_dias_calendario(
    '[{"fecha":"2099-01-07","nombre":"Importado TK103","tipo":"FERIADO_NACIONAL"}]'::jsonb)),
  0::bigint, 'TK-103 · UC-102: reimportar el mismo día no duplica');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(
  (SELECT error FROM private.importar_dias_calendario(
    '[{"fecha":"2099-01-08","nombre":"Otro","tipo":"FERIADO_NACIONAL"}]'::jsonb)),
  'AUT-SIN-PERMISO', 'TK-103 · UC-102: sin feriados:administrar no se importa');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-103 · RN-LIQ-52/55: la generación lee días con confirmación, divisor y porcentajes.
SELECT set_config('test.cal_tk103', (SELECT id::text FROM public.calendario_empresa
  WHERE fecha = '2099-01-05' AND empresa_id = current_setting('test.empresa_tk103')::bigint), true);
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk103')::bigint,
    current_setting('test.cal_tk103')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el puente'),
  NULL, 'TK-103 · RN-LIQ-48: también se confirma trabajo en un día no laborable');
SELECT is(
  (SELECT e->'dias'->0->'confirmacion'->'tramos'->0->>'desde' FROM jsonb_array_elements(
     (private.datos_dias_especiales_generacion(current_setting('test.periodo_tk103')::bigint)->'empleados')) e
   WHERE (e->>'empleadoId')::bigint = current_setting('test.emp_tk103')::bigint),
  '480', 'TK-103 · RN-LIQ-55: la generación lee los tramos confirmados del día');
SELECT is(
  (SELECT e->>'divisorHoras' FROM jsonb_array_elements(
     (private.datos_dias_especiales_generacion(current_setting('test.periodo_tk103')::bigint)->'empleados')) e
   WHERE (e->>'empleadoId')::bigint = current_setting('test.emp_tk103')::bigint),
  '200', 'TK-103 · RN-LIQ-45: la generación lee el divisor vigente de la categoría');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(jsonb_array_length(private.datos_dias_especiales_generacion(current_setting('test.periodo_tk103')::bigint)->'empleados'),
  0, 'TK-103 · RN-AUT-03: sin planilla:generar no hay datos de días especiales');

-- TK-103 (ronda 2) · UC-76 confirmación masiva: el día puntual y las fechas activas.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(
  (private.dia_calendario_por_id(current_setting('test.cal_tk103')::bigint)->>'pagaSiNoTrabaja'),
  'true', 'TK-103 · UC-76: dia_calendario_por_id devuelve el día con su marca de pago');
SELECT is(
  (private.fechas_activas_empleado(current_setting('test.emp_tk103')::bigint)->>'fechaIngreso'),
  '2020-01-01', 'TK-103 · UC-76: fechas_activas_empleado devuelve el ingreso del legajo de la empresa activa');

SELECT * FROM finish();
ROLLBACK;
