BEGIN;
SELECT plan(18);

-- Escenario: empresa, dos categorias y un legajo (UC-45/46 · TK-67).
INSERT INTO public.empresas (nombre) VALUES ('TK-67 presentismo');
SELECT set_config('test.empresa_tk67', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-67 presentismo'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT current_setting('test.empresa_tk67')::bigint, 'TK67A', 'Producción TK67', 'MENSUAL';
SELECT set_config('test.categoria_tk67', (SELECT id::text FROM public.categorias WHERE codigo = 'TK67A'), true);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99167001', 'Uno', 'Presentismo TK67', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk67')::bigint LIMIT 1;
SELECT set_config('test.emp_tk67', (SELECT id::text FROM public.empleados WHERE dni = '99167001'), true);

INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk67')::bigint, u.id, p.id, true, 'ACTIVA'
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
  AND empresa_id <> current_setting('test.empresa_tk67')::bigint;

-- UC-45 · TK-67: Finanzas guarda con efecto y prorrateo por horas.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.guardar_presentismo(current_setting('test.categoria_tk67')::bigint,
    'FIJO'::public.tipo_forma_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    NULL::numeric, 100000::bigint, '2099-01-01'::date,
    'PRORRATEO'::public.presentismo_efecto, 'HORAS'::public.presentismo_prorrateo,
    'CONFIRMADO'::public.presentismo_criterio),
  NULL, 'UC-45 · TK-67: Finanzas guarda el presentismo con prorrateo por horas');

-- TK-67: el llamado anterior de seis argumentos conserva el criterio ANTERIOR.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_presentismo(current_setting('test.categoria_tk67')::bigint,
    'FIJO'::public.tipo_forma_concepto, 'SALARIO_BASICO'::public.tipo_base_concepto,
    NULL::numeric, 110000::bigint, '2099-02-01'::date),
  NULL, 'TK-67: la configuracion legada se sigue guardando sin campos nuevos');

SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(private.consultar_presentismos()) p
      WHERE p->>'categoriaNombre' = 'Producción TK67' AND p->>'efecto' = 'PRORRATEO'
        AND p->>'prorrateoPor' = 'HORAS' AND p->>'criterio' = 'CONFIRMADO' $$,
  $$ VALUES (1::bigint) $$,
  'UC-45 · TK-67: el historial trae efecto, prorrateo y criterio');
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(private.consultar_presentismos()) p
      WHERE p->>'categoriaNombre' = 'Producción TK67' AND p->>'criterio' = 'ANTERIOR'
        AND (p->>'montoCentavos')::bigint = 110000 $$,
  $$ VALUES (1::bigint) $$,
  'TK-67: la vigencia legada queda con el criterio anterior');

-- TK-67: incidencias confirmadas y pendientes; Finanzas no las registra.
SELECT is(private.registrar_incidencia_presentismo(current_setting('test.emp_tk67')::bigint,
    '2099-01-05'::date, 'TARDANZA'::public.presentismo_incidencia_tipo, 45,
    'CONFIRMADA'::public.presentismo_incidencia_estado, 'Transito'),
  NULL, 'TK-67: RRHH registra una tardanza confirmada');
SELECT is(private.registrar_incidencia_presentismo(current_setting('test.emp_tk67')::bigint,
    '2099-01-06'::date, 'SALIDA_ANTICIPADA'::public.presentismo_incidencia_tipo, 0,
    'CONFIRMADA'::public.presentismo_incidencia_estado, NULL),
  'LIQ-PRESENTISMO-VALOR-INVALIDO', 'TK-67: los minutos tienen que ser positivos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.registrar_incidencia_presentismo(current_setting('test.emp_tk67')::bigint,
    '2099-01-05'::date, 'TARDANZA'::public.presentismo_incidencia_tipo, 30,
    'CONFIRMADA'::public.presentismo_incidencia_estado, NULL),
  'AUT-SIN-PERMISO', 'TK-67: Finanzas configura pero no registra incidencias');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-67 (doble conteo): una tardanza sobre un dia con falta injustificada
-- no vuelve a restar en el prorrateo por horas; la de otro dia si cuenta.
INSERT INTO public.tipos_falta (empresa_id, codigo, nombre, descuenta_sueldo)
SELECT current_setting('test.empresa_tk67')::bigint, 'TK67F', 'Falta TK67', true;
INSERT INTO public.faltas (empleado_id, tipo_falta_id, descuenta_sueldo, fecha_desde, fecha_hasta, estado_justificacion)
SELECT current_setting('test.emp_tk67')::bigint, id, true, '2099-01-05', '2099-01-05', 'SIN_JUSTIFICAR'
FROM public.tipos_falta WHERE codigo = 'TK67F';
SELECT is(private.registrar_incidencia_presentismo(current_setting('test.emp_tk67')::bigint,
    '2099-01-06'::date, 'SALIDA_ANTICIPADA'::public.presentismo_incidencia_tipo, 30,
    'CONFIRMADA'::public.presentismo_incidencia_estado, NULL),
  NULL, 'TK-67: RRHH registra una salida anticipada confirmada en otro dia');
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
SELECT current_setting('test.empresa_tk67')::bigint, 2099, 1, '2099-01-01', '2099-01-31'
ON CONFLICT DO NOTHING;
SELECT results_eq(
  $$ SELECT (e->>'presentismoIncidenciasMinutos')::integer
      FROM jsonb_array_elements(private.datos_generacion_planilla(
        (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1)) -> 'empleados') e
      WHERE (e->>'empleadoId')::bigint = current_setting('test.emp_tk67')::bigint $$,
  $$ VALUES (30) $$,
  'TK-67: la incidencia del dia injustificado no se cuenta dos veces');

-- Escenario de borrador con propuesta reducida y pendiente de revision.
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
SELECT current_setting('test.empresa_tk67')::bigint, 2099, 1, '2099-01-01', '2099-01-31'
ON CONFLICT DO NOTHING;
INSERT INTO public.planillas (periodo_id)
SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1
ON CONFLICT DO NOTHING;
SELECT set_config('test.planilla_tk67',
  (SELECT id::text FROM public.planillas WHERE periodo_id =
    (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1)), true);
INSERT INTO public.presentismo_propuestas (
  planilla_id, empleado_id, categoria_id, forma, base, tasa, monto_centavos, vigencia_usada,
  efecto, prorrateo_por, criterio,
  faltas_injustificadas, faltas_justificadas, faltas_pendientes,
  dias_programados, dias_trabajados, minutos_programados, minutos_trabajados,
  incidencias_minutos, importe_lleno_centavos, importe_centavos)
SELECT current_setting('test.planilla_tk67')::bigint, current_setting('test.emp_tk67')::bigint,
  current_setting('test.categoria_tk67')::bigint, 'FIJO', 'SALARIO_BASICO', NULL, 100000, '2099-01-01',
  'PRORRATEO', 'HORAS', 'CONFIRMADO',
  1, 0, 1, 20, 19, 12000, 11355, 45, 100000, 94500;

UPDATE public.presentismo_propuestas SET datos_insuficientes = true
WHERE planilla_id = current_setting('test.planilla_tk67')::bigint;
SELECT is((SELECT datos_insuficientes FROM public.presentismo_propuestas
    WHERE planilla_id = current_setting('test.planilla_tk67')::bigint),
  true, 'TK-67: la propuesta guarda la falta de datos para prorratear por horas');
UPDATE public.presentismo_propuestas SET datos_insuficientes = false
WHERE planilla_id = current_setting('test.planilla_tk67')::bigint;

SELECT is(private.transicionar_planilla(
    (SELECT id FROM public.periodos_liquidacion WHERE anio = 2099 AND mes = 1), 'ENVIAR', NULL),
  'LIQ-PRESENTISMO-PENDIENTE', 'RN-LIQ-41 · TK-67: la revision pendiente bloquea el envio');

-- UC-46 · TK-67: pagar el premio integro rechazando la reduccion.
SELECT is(private.decidir_presentismo(current_setting('test.planilla_tk67')::bigint,
    current_setting('test.emp_tk67')::bigint, 'PAGAR_INTEGRO', 'Pendiente ya revisada'),
  NULL, 'UC-46 · TK-67: RRHH paga el premio integro');
SELECT results_eq(
  $$ SELECT estado = 'APLICADO' AND importe_aplicado_centavos = 100000
      AND importe_lleno_centavos = 100000 AND importe_centavos = 94500
      AND decidido_por = '00000000-0000-4000-8000-000000000102'::uuid
    FROM public.presentismo_propuestas
    WHERE planilla_id = current_setting('test.planilla_tk67')::bigint $$,
  $$ VALUES (true) $$,
  'UC-46 · TK-67: el integro guarda el completo aplicado y el sugerido');

SELECT is(private.decidir_presentismo(current_setting('test.planilla_tk67')::bigint,
    current_setting('test.emp_tk67')::bigint, 'REVERTIR', NULL),
  NULL, 'UC-46 · TK-67: revertir vuelve a pendiente');
SELECT is(private.decidir_presentismo(current_setting('test.planilla_tk67')::bigint,
    current_setting('test.emp_tk67')::bigint, 'APLICAR', NULL),
  NULL, 'UC-46 · TK-67: aplicar la reduccion');
SELECT results_eq(
  $$ SELECT importe_aplicado_centavos = 94500 FROM public.presentismo_propuestas
    WHERE planilla_id = current_setting('test.planilla_tk67')::bigint $$,
  $$ VALUES (true) $$,
  'UC-46 · TK-67: la reduccion aplicada es el importe sugerido');

SELECT is(private.decidir_presentismo(current_setting('test.planilla_tk67')::bigint,
    current_setting('test.emp_tk67')::bigint, 'SUMAR', NULL),
  'LIQ-PRESENTISMO-ESTADO-INVALIDO', 'UC-46: una accion desconocida se rechaza');

SELECT results_eq(
  $$ SELECT count(DISTINCT entidad) FROM public.auditoria_eventos
      WHERE entidad IN ('presentismos', 'presentismo_propuestas', 'presentismo_incidencias')
        AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid $$,
  $$ VALUES (3::bigint) $$,
  'RN-AUD-02 · TK-67: configuracion, decision e incidencias quedan auditadas');

SELECT * FROM finish();
ROLLBACK;
