BEGIN;
SELECT plan(21);

-- Escenario: empresa de prueba, empleado y categoría; RRHH administra.
INSERT INTO public.empresas (nombre) VALUES ('M4.1 conceptos etapa');
SELECT set_config('test.empresa_m41', (SELECT id::text FROM public.empresas WHERE nombre = 'M4.1 conceptos etapa'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_m41')::bigint, 'M41C', 'Producción M41', 'MENSUAL';
SELECT set_config('test.categoria_m41', (SELECT id::text FROM public.categorias WHERE codigo = 'M41C'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT current_setting('test.empresa_m41')::bigint, 'M41U', 'Planta M41';
SELECT set_config('test.unidad_m41', (SELECT id::text FROM public.unidades_negocio WHERE codigo = 'M41U'), true);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99141001', 'Uno', 'Concepto', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m41')::bigint LIMIT 1;
SELECT set_config('test.emp_m41', (SELECT id::text FROM public.empleados WHERE dni = '99141001'), true);

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_m41')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_m41')::bigint;

-- UC-28 · RN-LIQ-33/34: alta de concepto bruto y neto con su primera vigencia.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_concepto(current_setting('test.empresa_m41')::bigint, 'PREMIO_M41', 'Premio producción',
    'BONIFICACION'::public.tipo_concepto, 'EMPLEADO'::public.tipo_alcance_concepto, 5::smallint,
    'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
    'PORCENTAJE'::public.tipo_forma_concepto, 10.000, NULL::bigint, '2027-01-01'::date),
  NULL, 'UC-28: RRHH crea el concepto bruto con su primera vigencia');
SELECT is(private.guardar_concepto(current_setting('test.empresa_m41')::bigint, 'ADELANTO_M41', 'Adelanto',
    'DESCUENTO'::public.tipo_concepto, 'EMPLEADO'::public.tipo_alcance_concepto, 6::smallint,
    'NETO'::public.tipo_etapa_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    'FIJO'::public.tipo_forma_concepto, NULL::numeric, 25000::bigint, '2027-01-01'::date),
  NULL, 'UC-28: RRHH crea el concepto neto fijo');
SELECT results_eq(
  $$ SELECT count(*) FROM public.conceptos WHERE empresa_id = current_setting('test.empresa_m41')::bigint
      AND codigo IN ('PREMIO_M41', 'ADELANTO_M41') $$,
  $$ VALUES (2::bigint) $$,
  'RN-LIQ-34: los dos conceptos quedan en el catálogo');

SELECT results_eq(
  $$ SELECT v.etapa::text = 'BRUTO' AND v.base::text = 'BRUTO_SIN_FALTAS'
      AND v.forma::text = 'PORCENTAJE' AND v.orden_aplicacion = 5
    FROM public.conceptos c JOIN public.conceptos_valores v ON v.concepto_id = c.id
    WHERE c.codigo = 'PREMIO_M41' $$,
  $$ VALUES (true) $$,
  'RN-LIQ-34: la vigencia congela etapa, base, forma y orden');

-- Errores por campo (códigos estables de docs/02).
SELECT is(private.guardar_concepto(current_setting('test.empresa_m41')::bigint, 'PREMIO_M41', 'Otro',
    'BONIFICACION'::public.tipo_concepto, 'EMPLEADO'::public.tipo_alcance_concepto, 5::smallint,
    'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
    'PORCENTAJE'::public.tipo_forma_concepto, 10.000, NULL::bigint, '2027-01-01'::date),
  'LIQ-CONCEPTO-DUPLICADO', 'RN-LIQ-34: el código es único por empresa');
SELECT is(private.guardar_concepto(current_setting('test.empresa_m41')::bigint, 'OTRO_M41', 'Otro',
    'DESCUENTO'::public.tipo_concepto, 'EMPLEADO'::public.tipo_alcance_concepto, 6::smallint,
    'NETO'::public.tipo_etapa_concepto, NULL::public.tipo_base_concepto,
    'FIJO'::public.tipo_forma_concepto, NULL::numeric, 10000::bigint, '2027-01-01'::date),
  'LIQ-CONCEPTO-BASE-REQUERIDA', 'RN-LIQ-34: sin base se rechaza con el código del campo');
SELECT is(private.guardar_concepto(current_setting('test.empresa_m41')::bigint, 'OTRO_M41', 'Otro',
    'BONIFICACION'::public.tipo_concepto, 'EMPLEADO'::public.tipo_alcance_concepto, 6::smallint,
    'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
    'FIJO'::public.tipo_forma_concepto, NULL::numeric, 0::bigint, '2027-01-01'::date),
  'LIQ-CONCEPTO-MONTO-INVALIDO', 'RN-LIQ-34: monto fijo cero es inválido');

-- UC-28 · RN-AUT-03: sin conceptos:administrar no se administra el catálogo.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_concepto(current_setting('test.empresa_m41')::bigint, 'CLANDESTINO', 'X',
    'BONIFICACION'::public.tipo_concepto, 'EMPLEADO'::public.tipo_alcance_concepto, 1::smallint,
    'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
    'PORCENTAJE'::public.tipo_forma_concepto, 10.000, NULL::bigint, '2027-01-01'::date),
  'AUT-SIN-PERMISO', 'RN-AUT-03: un empleado sin permiso no crea conceptos');

-- UC-28 · RN-LIQ-33: asignación por empleado, sin solapes.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.asignar_concepto(
    (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'),
    current_setting('test.emp_m41')::bigint, NULL::bigint, '2027-01-01'::date, NULL::date),
  NULL, 'RN-LIQ-33: RRHH asigna el concepto por empleado');
SELECT is(private.asignar_concepto(
    (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'),
    current_setting('test.emp_m41')::bigint, NULL::bigint, '2027-06-01'::date, NULL::date),
  'LIQ-ASIGNACION-SOLAPADA', 'RN-LIQ-33: la asignación solapada se rechaza');
SELECT is(private.asignar_concepto(
    (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'),
    current_setting('test.emp_m41')::bigint, current_setting('test.categoria_m41')::bigint,
    '2028-01-01'::date, NULL::date),
  'LIQ-ASIGNACION-INVALIDA', 'RN-LIQ-33: empleado y categoría a la vez es inválido');
SELECT is(private.asignar_concepto(999999::bigint,
    current_setting('test.emp_m41')::bigint, NULL::bigint, '2028-01-01'::date, NULL::date),
  'LIQ-CONCEPTO-NO-ENCONTRADO', 'UC-28: concepto inexistente se informa');

-- RN-LIQ-34: nueva vigencia cierra la anterior; sin solape.
SELECT is(private.cargar_vigencia_concepto(
    (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'),
    'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_CON_FALTAS'::public.tipo_base_concepto,
    'PORCENTAJE'::public.tipo_forma_concepto, 12.000, NULL::bigint, '2027-06-01'::date),
  NULL, 'RN-LIQ-34: RRHH carga una tasa nueva');
SELECT results_eq(
  $$ SELECT vigente_hasta = '2027-05-31'::date FROM public.conceptos_valores v
      JOIN public.conceptos c ON c.id = v.concepto_id
      WHERE c.codigo = 'PREMIO_M41' AND v.vigente_hasta IS NOT NULL $$,
  $$ VALUES (true) $$,
  'RN-LIQ-04: la vigencia anterior cierra el día previo');
SELECT is(private.cargar_vigencia_concepto(
    (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'),
    'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
    'PORCENTAJE'::public.tipo_forma_concepto, 11.000, NULL::bigint, '2027-03-01'::date),
  'TASA-VIGENCIA-SOLAPADA', 'RN-LIQ-33: la vigencia solapada se rechaza');

-- La coherencia de la taxonomía vive en la base: un aporte no lleva etapa.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT throws_ok(
  $$ INSERT INTO public.conceptos_valores (concepto_id, tasa, vigente_desde, etapa, base, forma)
    VALUES ((SELECT id FROM public.conceptos
      WHERE codigo = 'JUBILACION' AND empresa_id = current_setting('test.empresa_m41')::bigint), 11,
      '2028-01-01', 'BRUTO', 'SALARIO_BASICO', 'PORCENTAJE') $$,
  '23514', NULL,
  'RN-LIQ-36: un aporte no acepta etapa, base ni forma');

-- RN-AUD-02: alta, asignación y vigencia quedan auditadas.
SELECT results_eq(
  $$ SELECT count(DISTINCT entidad) FROM public.auditoria_eventos
      WHERE entidad IN ('conceptos', 'conceptos_valores', 'conceptos_asignaciones')
        AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid $$,
  $$ VALUES (3::bigint) $$,
  'RN-AUD-02: concepto, vigencia y asignación quedan auditados');

-- El listado ampliado trae alcance, vigencias y asignaciones.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(private.consultar_conceptos()) c
      WHERE c->>'codigo' = 'PREMIO_M41'
        AND c->>'alcance' = 'EMPLEADO'
        AND (SELECT count(*) FROM jsonb_array_elements(c->'valores')) = 2
        AND (SELECT count(*) FROM jsonb_array_elements(c->'asignaciones')) = 1 $$,
  $$ VALUES (1::bigint) $$,
  'UC-28: el listado ampliado muestra alcance, vigencias y asignaciones');

-- RN-LIQ-37: el congelado de la regla en la línea es obligatorio por check.
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
SELECT current_setting('test.empresa_m41')::bigint, 2099, 12, '2099-12-01', '2099-12-31';
INSERT INTO public.planillas (periodo_id) SELECT id FROM public.periodos_liquidacion WHERE anio = 2099;
INSERT INTO public.lineas_planilla (planilla_id, empleado_id, legajo, nombre_completo,
  unidad_negocio_id, unidad_negocio_nombre, forma_pago_id, porcentaje_rd, porcentaje_mt,
  dias_periodo, dias_con_actividad, estado)
SELECT p.id, current_setting('test.emp_m41')::bigint, '411', 'Concepto, Uno',
  current_setting('test.unidad_m41')::bigint, 'Planta M41', f.id, 100.00, 0.00, 31, 31, 'BLOQUEADA'
FROM public.planillas p, public.formas_pago f
WHERE p.periodo_id = (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099)
  AND f.empresa_id = current_setting('test.empresa_m41')::bigint
LIMIT 1;
SELECT is((SELECT count(*) FROM public.lineas_planilla), 1::bigint, 'preparación: línea de prueba creada');
SELECT throws_ok(
  $$ INSERT INTO public.lineas_conceptos (linea_planilla_id, concepto_id, tipo, descripcion, importe, orden)
    SELECT id, (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'), 'BONIFICACION',
      'Premio producción', 100.00, 5 FROM public.lineas_planilla LIMIT 1 $$,
  '23514', NULL,
  'RN-LIQ-37: una línea de concepto sin etapa congelada se rechaza');
SELECT lives_ok(
  $$ INSERT INTO public.lineas_conceptos (linea_planilla_id, concepto_id, tipo, descripcion, importe, orden,
      etapa, regla_base, forma, vigencia_usada)
    SELECT id, (SELECT id FROM public.conceptos WHERE codigo = 'PREMIO_M41'), 'BONIFICACION',
      'Premio producción', 100.00, 5, 'BRUTO', 'BRUTO_SIN_FALTAS', 'PORCENTAJE', '2027-01-01'
    FROM public.lineas_planilla LIMIT 1 $$,
  'RN-LIQ-37: la línea con etapa congela base, forma y vigencia');

SELECT * FROM finish();
ROLLBACK;
