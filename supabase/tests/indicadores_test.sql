BEGIN;
SELECT plan(18);

WITH e AS (INSERT INTO public.empresas (nombre) VALUES ('Demo indicadores') RETURNING id)
SELECT set_config('test.kpi_empresa', id::text, true) FROM e;
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT current_setting('test.kpi_empresa')::bigint, codigo, nombre
FROM (VALUES ('KPI-A', 'Unidad A'), ('KPI-B', 'Unidad B')) u(codigo, nombre);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, fecha_nacimiento, forma_pago_default_id)
SELECT dni, nombre, 'Demo indicadores', '2024-02-10', (current_date - interval '30 years')::date, f.id
FROM (VALUES ('01006721', 'Ana'), ('01006722', 'Luis')) e(dni, nombre)
CROSS JOIN LATERAL (SELECT id FROM public.formas_pago WHERE empresa_id = current_setting('test.kpi_empresa')::bigint ORDER BY id LIMIT 1) f;
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT e.id, u.id, '2024-02-10' FROM public.empleados e
JOIN public.unidades_negocio u ON u.empresa_id = current_setting('test.kpi_empresa')::bigint
  AND u.codigo = CASE e.dni WHEN '01006721' THEN 'KPI-A' ELSE 'KPI-B' END
WHERE e.dni IN ('01006721', '01006722');
SELECT set_config('test.kpi_unidad', id::text, true) FROM public.unidades_negocio
WHERE empresa_id = current_setting('test.kpi_empresa')::bigint AND codigo = 'KPI-A';
SELECT set_config('test.kpi_unidad_ajena', id::text, true) FROM public.unidades_negocio
WHERE empresa_id = current_setting('test.kpi_empresa')::bigint AND codigo = 'KPI-B';
-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.kpi_empresa')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'JEFE_UNIDAD' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104')
  AND empresa_id <> current_setting('test.kpi_empresa')::bigint;

INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
VALUES (current_setting('test.kpi_empresa')::bigint,
        '00000000-0000-4000-8000-000000000104', current_setting('test.kpi_unidad')::bigint);
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, estado_justificacion, justificacion)
SELECT e.id, t.id, '2024-02-12', '2024-02-13', 'PENDIENTE_REVISION', 'Demo KPI' FROM public.empleados e
CROSS JOIN LATERAL (SELECT id FROM public.tipos_falta WHERE empresa_id = current_setting('test.kpi_empresa')::bigint ORDER BY id LIMIT 1) t
WHERE e.dni IN ('01006721', '01006722');
INSERT INTO public.sanciones (empleado_id, nivel_sancion_id, fecha_hecho, fecha_aplicacion, titulo, descripcion, vencimiento_en, impuesta_por)
SELECT e.id, n.id, '2024-02-12', '2024-02-12', 'Demo KPI', 'Demo KPI', '2024-03-12', '00000000-0000-4000-8000-000000000102'
FROM public.empleados e
CROSS JOIN LATERAL (SELECT id FROM public.niveles_sancion WHERE empresa_id = current_setting('test.kpi_empresa')::bigint ORDER BY id LIMIT 1) n
WHERE e.dni IN ('01006721', '01006722');
INSERT INTO public.sanciones (empleado_id, nivel_sancion_id, fecha_hecho, fecha_aplicacion, titulo, descripcion, vencimiento_en, impuesta_por)
SELECT e.id, n.id, current_date, current_date, 'Demo vigente', 'Demo vigente', current_date + 30, '00000000-0000-4000-8000-000000000102'
FROM public.empleados e
CROSS JOIN LATERAL (SELECT id FROM public.niveles_sancion WHERE empresa_id = current_setting('test.kpi_empresa')::bigint ORDER BY id LIMIT 1) n
WHERE e.dni = '01006721';
INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
SELECT id, 2024, 14, 1, 300 FROM public.empleados WHERE dni IN ('01006721', '01006722');
WITH periodos AS (
  INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
  VALUES (current_setting('test.kpi_empresa')::bigint, 2024, 2, '2024-02-01', '2024-02-29'),
         (current_setting('test.kpi_empresa')::bigint, 2024, 3, '2024-03-01', '2024-03-31')
  RETURNING id
)
INSERT INTO public.planillas (periodo_id) SELECT id FROM periodos;
INSERT INTO public.lineas_planilla (planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id,
  unidad_negocio_nombre, forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado, neto_pagar)
SELECT p.id, e.id, e.legajo, e.nombres, u.id, u.nombre, e.forma_pago_default_id, 100, 0, 29, 20, 'BLOQUEADA', 1500
FROM public.planillas p JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
CROSS JOIN public.empleados e JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
JOIN public.unidades_negocio u ON u.id = eu.unidad_negocio_id
WHERE pe.empresa_id = current_setting('test.kpi_empresa')::bigint AND e.dni IN ('01006721', '01006722');
UPDATE public.planillas SET estado = 'PAGADA', pagada_en = '2024-03-01'
WHERE periodo_id IN (SELECT id FROM public.periodos_liquidacion
  WHERE empresa_id = current_setting('test.kpi_empresa')::bigint AND mes = 2);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace
  AND relname IN ('v_kpi_sueldos', 'v_dias_esperados', 'v_kpi_faltas', 'v_kpi_sanciones', 'v_kpi_vacaciones')
  AND reloptions @> ARRAY['security_invoker=true']), 5::bigint, 'T6.1: las cinco vistas invocan con el rol del usuario');
SELECT is((SELECT sum(neto_pagar) FROM public.v_kpi_sueldos
  WHERE anio = 2024 AND unidad_negocio_id = current_setting('test.kpi_unidad')::bigint), 1500::numeric,
  'RN-KPI-01: solo se suma la planilla pagada');
SELECT is((SELECT sum(dias)::integer FROM public.v_dias_esperados
  WHERE mes = '2024-02-01' AND unidad_negocio_id = current_setting('test.kpi_unidad')::bigint), 20,
  'RN-KPI-02: febrero bisiesto cuenta desde el primer día de asignación');
SELECT is((SELECT sum(dias)::integer FROM public.v_kpi_faltas
  WHERE mes = '2024-02-01' AND unidad_negocio_id = current_setting('test.kpi_unidad')::bigint), 2,
  'RN-KPI-02: dos días de falta en la unidad al inicio de la falta');
SELECT results_eq($$
  SELECT sanciones, vigentes, peso_vigente::bigint FROM public.v_kpi_sanciones
  WHERE mes = '2024-02-01' AND unidad_negocio_id = current_setting('test.kpi_unidad')::bigint
$$, $$ VALUES (1::bigint, 0::bigint, 0::bigint) $$, 'RN-KPI-03: se cuenta la sanción vencida solo en la tendencia');
SELECT is((SELECT sum(vigentes)::integer FROM public.v_kpi_sanciones
  WHERE unidad_negocio_id = current_setting('test.kpi_unidad')::bigint), 1,
  'RN-KPI-03: se cuenta la sanción vigente en el riesgo actual');
SELECT is((SELECT pendientes::integer FROM public.v_kpi_vacaciones
  WHERE anio_periodo = 2024 AND unidad_negocio_id = current_setting('test.kpi_unidad')::bigint), 14,
  'UC-36: saldo vacacional pendiente');
SELECT is(private.datos_inicio('2024-02-01', current_setting('test.kpi_unidad')::bigint)->>'faltasPendientes',
  '1', 'T6.2: RRHH ve la revisión pendiente de la unidad seleccionada');
SELECT is(private.datos_inicio('2024-02-01', current_setting('test.kpi_unidad')::bigint)->'proximos'->0->>'nombre',
  'Ana Demo indicadores', 'T6.2: Próximos incluye el cumpleaños de la unidad seleccionada');
SELECT is((SELECT valores FROM private.sueldos_indicadores('2024-02-01', '2024-04-01',
  current_setting('test.kpi_unidad')::bigint, NULL, NULL) WHERE corte = 'total'),
  '[1, null, null, null, null, null, null, null]'::jsonb,
  'RN-KPI-04: el filtro de unidad oculta cada importe sin ocultar el conteo');
SELECT ok((SELECT bool_and(protegido) FROM private.sueldos_indicadores('2024-02-01', '2024-04-01',
  current_setting('test.kpi_unidad')::bigint, NULL, NULL)),
  'RN-KPI-04: se aplica el umbral al total, al tiempo, a la unidad y a la categoría');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT count(*) FROM public.v_kpi_sueldos), 0::bigint, 'RN-KPI-05: jefe sin permiso de sueldos');
SELECT is((SELECT count(*) FROM public.v_kpi_faltas WHERE mes = '2024-02-01'
  AND unidad_negocio_id IN (current_setting('test.kpi_unidad')::bigint, current_setting('test.kpi_unidad_ajena')::bigint)), 1::bigint,
  'RN-KPI-05: jefe consulta las faltas de una sola unidad de la demo');
SELECT is((SELECT count(*) FROM public.v_kpi_vacaciones WHERE anio_periodo = 2024
  AND unidad_negocio_id IN (current_setting('test.kpi_unidad')::bigint, current_setting('test.kpi_unidad_ajena')::bigint)), 1::bigint,
  'RN-KPI-05: jefe consulta vacaciones de su unidad');
SELECT is((SELECT count(*) FROM public.v_dias_esperados WHERE mes = '2024-02-01'
  AND unidad_negocio_id IN (current_setting('test.kpi_unidad')::bigint, current_setting('test.kpi_unidad_ajena')::bigint)), 1::bigint,
  'RN-KPI-05: el denominador de ausentismo excluye unidades ajenas');
SELECT is((SELECT count(*) FROM public.v_kpi_sanciones WHERE mes = '2024-02-01'
  AND unidad_negocio_id IN (current_setting('test.kpi_unidad')::bigint, current_setting('test.kpi_unidad_ajena')::bigint)), 1::bigint,
  'RN-KPI-05: el jefe solo ve sanciones en su alcance');
SELECT is(private.datos_inicio('2024-02-01', current_setting('test.kpi_unidad_ajena')::bigint), NULL,
  'T6.2: el jefe no puede consultar el Inicio de una unidad ajena');
SELECT is((SELECT valores FROM private.sueldos_indicadores('2024-02-01', '2024-04-01', NULL, NULL, NULL)
  WHERE corte = 'total'), '[0, null, null, null, null, null, null, null]'::jsonb,
  'UC-36: consultar directamente sueldos como jefe no revela ni conteos');
SELECT * FROM finish();
ROLLBACK;
