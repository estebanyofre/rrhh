BEGIN;
SELECT plan(18);

-- Escenario: empresa de prueba, categoría mensual y un legajo (UC-45/46).
INSERT INTO public.empresas (nombre) VALUES ('M4.2 presentismo');
SELECT set_config('test.empresa_m42', (SELECT id::text FROM public.empresas WHERE nombre = 'M4.2 presentismo'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_m42')::bigint, 'M42C', 'Producción M42', 'MENSUAL';
SELECT set_config('test.categoria_m42', (SELECT id::text FROM public.categorias WHERE codigo = 'M42C'), true);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99142001', 'Uno', 'Presentismo', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m42')::bigint LIMIT 1;
SELECT set_config('test.emp_m42', (SELECT id::text FROM public.empleados WHERE dni = '99142001'), true);

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_m42')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000103' THEN 'FINANZAS'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000103',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105',
                     '00000000-0000-4000-8000-000000000103')
  AND empresa_id <> current_setting('test.empresa_m42')::bigint;

-- UC-45 · RN-LIQ-38: RRHH configura monto fijo por categoría y vigencia.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_presentismo(current_setting('test.categoria_m42')::bigint,
    'FIJO'::public.tipo_forma_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    NULL::numeric, 100000::bigint, '2099-01-01'::date),
  NULL, 'UC-45: RRHH guarda la configuración fija del presentismo');
SELECT is(private.guardar_presentismo(current_setting('test.categoria_m42')::bigint,
    'PORCENTAJE'::public.tipo_forma_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
    5.000, NULL::bigint, '2099-01-01'::date),
  'LIQ-PRESENTISMO-VIGENCIA-SOLAPADA', 'UC-45: la vigencia solapada se rechaza');
SELECT is(private.guardar_presentismo(current_setting('test.categoria_m42')::bigint,
    'FIJO'::public.tipo_forma_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    NULL::numeric, 0::bigint, '2099-02-01'::date),
  'LIQ-PRESENTISMO-VALOR-INVALIDO', 'UC-45: el monto fijo cero es inválido');
SELECT is(private.guardar_presentismo(current_setting('test.categoria_m42')::bigint,
    'FIJO'::public.tipo_forma_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    NULL::numeric, 100000::bigint, '2099-02-15'::date),
  'LIQ-PRESENTISMO-VIGENCIA-INVALIDA', 'UC-45: la vigencia tiene que ser el primer día del mes');

-- UC-45 · RN-AUT-03: sin conceptos:administrar no configura.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_presentismo(current_setting('test.categoria_m42')::bigint,
    'FIJO'::public.tipo_forma_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    NULL::numeric, 100000::bigint, '2099-03-01'::date),
  'AUT-SIN-PERMISO', 'RN-AUT-03: un empleado sin permiso no configura el presentismo');

-- UC-45: el listado trae la configuración con su categoría.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(private.consultar_presentismos()) p
      WHERE p->>'categoriaNombre' = 'Producción M42' AND p->>'forma' = 'FIJO'
        AND (p->>'montoCentavos')::bigint = 100000 $$,
  $$ VALUES (1::bigint) $$,
  'UC-45: el listado muestra la configuración por categoría');

-- Escenario de borrador: período, planilla y propuesta pendiente (UC-46).
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
SELECT current_setting('test.empresa_m42')::bigint, 2099, 1, '2099-01-01', '2099-01-31';
INSERT INTO public.planillas (periodo_id)
SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1;
SELECT set_config('test.planilla_m42',
  (SELECT id::text FROM public.planillas WHERE periodo_id =
    (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1)), true);
INSERT INTO public.presentismo_propuestas (
  planilla_id, empleado_id, categoria_id, forma, base, tasa, monto_centavos, vigencia_usada,
  faltas_injustificadas, faltas_justificadas, dias_programados, dias_trabajados, importe_centavos)
SELECT current_setting('test.planilla_m42')::bigint, current_setting('test.emp_m42')::bigint,
  current_setting('test.categoria_m42')::bigint, 'FIJO', 'SALARIO_BASICO', NULL, 100000, '2099-01-01',
  0, 3, 30, 27, 90000;

-- UC-46 · RN-LIQ-39/41: la pendiente bloquea el envío.
SELECT is(private.transicionar_planilla(
    (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1), 'ENVIAR', NULL),
  'LIQ-PRESENTISMO-PENDIENTE', 'RN-LIQ-41: la propuesta pendiente bloquea el envío');

-- UC-46: RRHH aplica, no puede aplicar dos veces, revierte y descarta.
SELECT is(private.decidir_presentismo(current_setting('test.planilla_m42')::bigint,
    current_setting('test.emp_m42')::bigint, 'APLICAR', NULL),
  NULL, 'UC-46: RRHH aplica la propuesta');
SELECT is(private.decidir_presentismo(current_setting('test.planilla_m42')::bigint,
    current_setting('test.emp_m42')::bigint, 'APLICAR', NULL),
  'LIQ-PRESENTISMO-ESTADO-INVALIDO', 'UC-46: no se puede aplicar dos veces sin revertir');
SELECT is(private.decidir_presentismo(current_setting('test.planilla_m42')::bigint,
    current_setting('test.emp_m42')::bigint, 'REVERTIR', 'Revisar de nuevo'),
  NULL, 'UC-46: RRHH revierte la decisión a pendiente');
SELECT results_eq(
  $$ SELECT estado = 'PENDIENTE' AND decidido_por IS NULL FROM public.presentismo_propuestas
      WHERE planilla_id = current_setting('test.planilla_m42')::bigint $$,
  $$ VALUES (true) $$,
  'UC-46: al revertir quedan limpios la decisión y su actor');
SELECT is(private.decidir_presentismo(current_setting('test.planilla_m42')::bigint,
    current_setting('test.emp_m42')::bigint, 'DESCARTAR', 'Sin presentismo este mes'),
  NULL, 'UC-46: RRHH descarta la propuesta con motivo');
SELECT results_eq(
  $$ SELECT estado = 'DESCARTADO' AND decidido_por = '00000000-0000-4000-8000-000000000102'::uuid
      AND motivo = 'Sin presentismo este mes'
    FROM public.presentismo_propuestas WHERE planilla_id = current_setting('test.planilla_m42')::bigint $$,
  $$ VALUES (true) $$,
  'UC-46: la decisión queda auditada con actor y motivo');

-- UC-46 · RN-AUT-03: decidir exige planilla:generar.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.decidir_presentismo(current_setting('test.planilla_m42')::bigint,
    current_setting('test.emp_m42')::bigint, 'REVERTIR', NULL),
  'AUT-SIN-PERMISO', 'RN-AUT-03: Finanzas no decide el presentismo');

-- Con todo decidido, el envío pasa; ya enviada, no se puede decidir.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.transicionar_planilla(
    (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1), 'ENVIAR', NULL),
  NULL, 'RN-LIQ-41: sin pendientes el envío procede');
SELECT is(private.decidir_presentismo(current_setting('test.planilla_m42')::bigint,
    current_setting('test.emp_m42')::bigint, 'APLICAR', NULL),
  'LIQ-TRANSICION-INVALIDA', 'UC-46: fuera del borrador no se decide');

-- RN-LIQ-40/41: los días de la propuesta nunca superan a los programados.
SELECT throws_ok(
  $$ INSERT INTO public.presentismo_propuestas (
      planilla_id, empleado_id, forma, base, tasa, monto_centavos, vigencia_usada,
      dias_programados, dias_trabajados, importe_centavos)
    VALUES (current_setting('test.planilla_m42')::bigint, 999999, 'FIJO', 'SALARIO_BASICO',
      NULL, 100000, '2099-01-01', 30, 31, 100000) $$,
  '23514', NULL, 'RN-LIQ-41: los días trabajados no superan a los programados');

-- RN-AUD-02: configuración y decisiones quedan auditadas.
SELECT results_eq(
  $$ SELECT count(DISTINCT entidad) FROM public.auditoria_eventos
      WHERE entidad IN ('presentismos', 'presentismo_propuestas')
        AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid $$,
  $$ VALUES (2::bigint) $$,
  'RN-AUD-02: configuración y decisiones de presentismo quedan auditadas');

SELECT * FROM finish();
ROLLBACK;
