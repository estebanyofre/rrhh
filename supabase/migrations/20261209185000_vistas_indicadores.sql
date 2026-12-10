-- RN-KPI-05: el alcance del indicador se comprueba sobre la unidad del hecho.
CREATE FUNCTION private.puede_leer_indicador(permiso text, unidad bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND permiso = ANY(a.permisos)
      AND (a.perfil <> 'JEFE_UNIDAD' OR unidad::text = ANY(a.unidades))
  );
$$;

CREATE FUNCTION private.empleado_en_indicador(permiso text, empleado bigint, fecha date)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio eu
    WHERE eu.empleado_id = empleado AND
      (fecha IS NULL OR daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> fecha)
      AND private.puede_leer_indicador(permiso, eu.unidad_negocio_id)
  );
$$;

CREATE FUNCTION private.planilla_pagada_para_indicadores(planilla bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.puede_leer_indicador('reportes:sueldos', NULL) AND EXISTS (
    SELECT 1 FROM public.planillas p WHERE p.id = planilla AND p.estado = 'PAGADA'
  );
$$;

REVOKE ALL ON FUNCTION private.puede_leer_indicador(text, bigint), private.empleado_en_indicador(text, bigint, date),
  private.planilla_pagada_para_indicadores(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.puede_leer_indicador(text, bigint), private.empleado_en_indicador(text, bigint, date),
  private.planilla_pagada_para_indicadores(bigint) TO rrhh_app;

GRANT SELECT (unidad_negocio_id, categoria_id, forma_pago_id, base_calculo, total_contribuciones, costo_laboral)
  ON public.lineas_planilla TO rrhh_app;
GRANT SELECT (estado) ON public.planillas TO rrhh_app;
GRANT SELECT (empleado_id, unidad_negocio_id, vigente_desde, vigente_hasta) ON public.empleado_unidad_negocio TO rrhh_app;
GRANT SELECT (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, estado_justificacion) ON public.faltas TO rrhh_app;
GRANT SELECT (id, descuenta_sueldo) ON public.tipos_falta TO rrhh_app;
GRANT SELECT (empleado_id, nivel_sancion_id, fecha_aplicacion, estado, vencimiento_en) ON public.sanciones TO rrhh_app;
GRANT SELECT (id, peso_riesgo) ON public.niveles_sancion TO rrhh_app;
GRANT SELECT (empleado_id, anio_periodo, dias_corresponden) ON public.vacaciones_saldos TO rrhh_app;
GRANT SELECT (empleado_id, anio_periodo, dias, estado) ON public.solicitudes_vacaciones TO rrhh_app;

CREATE POLICY indicadores_sueldos_lineas ON public.lineas_planilla FOR SELECT TO rrhh_app
  USING (private.planilla_pagada_para_indicadores(planilla_id));
CREATE POLICY indicadores_sueldos_planillas ON public.planillas FOR SELECT TO rrhh_app
  USING (estado = 'PAGADA' AND (SELECT private.puede_leer_indicador('reportes:sueldos', NULL)));
CREATE POLICY indicadores_sueldos_periodos ON public.periodos_liquidacion FOR SELECT TO rrhh_app
  USING ((SELECT private.puede_leer_indicador('reportes:sueldos', NULL))
    AND id IN (SELECT p.periodo_id FROM public.planillas p WHERE p.estado = 'PAGADA'));
CREATE POLICY indicadores_empleados ON public.empleados FOR SELECT TO rrhh_app
  USING (private.empleado_en_indicador('reportes:disciplina', id, NULL));
CREATE POLICY indicadores_asignaciones ON public.empleado_unidad_negocio FOR SELECT TO rrhh_app
  USING (private.puede_leer_indicador('reportes:disciplina', unidad_negocio_id)
    OR private.puede_leer_indicador('reportes:vacaciones', unidad_negocio_id));
CREATE POLICY indicadores_faltas ON public.faltas FOR SELECT TO rrhh_app
  USING (private.empleado_en_indicador('reportes:disciplina', empleado_id, fecha_desde));
CREATE POLICY indicadores_tipos_falta ON public.tipos_falta FOR SELECT TO rrhh_app
  USING ((SELECT EXISTS (SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND 'reportes:disciplina' = ANY(a.permisos))));
CREATE POLICY indicadores_sanciones ON public.sanciones FOR SELECT TO rrhh_app
  USING (private.empleado_en_indicador('reportes:disciplina', empleado_id, fecha_aplicacion));
CREATE POLICY indicadores_niveles_sancion ON public.niveles_sancion FOR SELECT TO rrhh_app
  USING ((SELECT EXISTS (SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND 'reportes:disciplina' = ANY(a.permisos))));
CREATE POLICY indicadores_saldos ON public.vacaciones_saldos FOR SELECT TO rrhh_app
  USING (private.empleado_en_indicador('reportes:vacaciones', empleado_id,
    (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date));
CREATE POLICY indicadores_solicitudes ON public.solicitudes_vacaciones FOR SELECT TO rrhh_app
  USING (private.empleado_en_indicador('reportes:vacaciones', empleado_id,
    (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date));

CREATE VIEW public.v_kpi_sueldos WITH (security_invoker = true) AS
SELECT pe.anio, pe.mes, l.unidad_negocio_id, l.categoria_id, l.forma_pago_id, p.estado,
  count(*) AS empleados, sum(l.base_calculo) AS base, sum(l.descuento_faltas) AS descuento_faltas,
  sum(l.total_aportes) AS aportes, sum(l.total_contribuciones) AS contribuciones,
  sum(l.total_ajustes) AS ajustes, sum(l.neto_relacion_dependencia) AS neto_rd,
  sum(l.monto_monotributo) AS monotributo, sum(l.neto_pagar) AS neto_pagar, sum(l.costo_laboral) AS costo_laboral,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY l.neto_pagar) AS neto_mediano
FROM public.lineas_planilla l JOIN public.planillas p ON p.id = l.planilla_id
JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
WHERE p.estado = 'PAGADA' AND private.puede_leer_indicador('reportes:sueldos', l.unidad_negocio_id)
GROUP BY pe.anio, pe.mes, l.unidad_negocio_id, l.categoria_id, l.forma_pago_id, p.estado;

CREATE VIEW public.v_dias_esperados WITH (security_invoker = true) AS
SELECT e.id AS empleado_id, m.inicio::date AS mes, eu.unidad_negocio_id,
  least(tramo.hasta, (m.inicio + interval '1 month - 1 day')::date) - greatest(tramo.desde, m.inicio::date) + 1 AS dias
FROM public.empleados e JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
CROSS JOIN LATERAL (
  SELECT greatest(e.fecha_ingreso, eu.vigente_desde) AS desde,
    least(e.fecha_egreso, eu.vigente_hasta,
      (date_trunc('month', statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires') + interval '1 month - 1 day')::date) AS hasta
) tramo
CROSS JOIN LATERAL generate_series(date_trunc('month', tramo.desde::timestamp),
  date_trunc('month', tramo.hasta::timestamp), interval '1 month') m(inicio)
WHERE tramo.desde <= tramo.hasta AND private.puede_leer_indicador('reportes:disciplina', eu.unidad_negocio_id);

CREATE VIEW public.v_kpi_faltas WITH (security_invoker = true) AS
SELECT date_trunc('month', f.fecha_desde::timestamp)::date AS mes, eu.unidad_negocio_id, f.tipo_falta_id,
  f.estado_justificacion, count(*) AS faltas, sum(f.fecha_hasta - f.fecha_desde + 1) AS dias,
  count(*) FILTER (WHERE f.estado_justificacion = 'JUSTIFICADA') AS justificadas,
  coalesce(sum(f.fecha_hasta - f.fecha_desde + 1)
    FILTER (WHERE t.descuenta_sueldo AND f.estado_justificacion <> 'JUSTIFICADA'), 0) AS dias_que_descuentan
FROM public.faltas f JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = f.empleado_id
  AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> f.fecha_desde
WHERE private.puede_leer_indicador('reportes:disciplina', eu.unidad_negocio_id)
GROUP BY 1, 2, 3, 4;

CREATE VIEW public.v_kpi_sanciones WITH (security_invoker = true) AS
SELECT date_trunc('month', s.fecha_aplicacion::timestamp)::date AS mes, eu.unidad_negocio_id, s.nivel_sancion_id,
  count(*) AS sanciones, count(*) FILTER (WHERE vigencia.vigente) AS vigentes,
  coalesce(sum(n.peso_riesgo) FILTER (WHERE vigencia.vigente), 0) AS peso_vigente
FROM public.sanciones s JOIN public.niveles_sancion n ON n.id = s.nivel_sancion_id
JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = s.empleado_id
  AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> s.fecha_aplicacion
CROSS JOIN LATERAL (
  SELECT s.estado = 'VIGENTE' AND s.vencimiento_en >= (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS vigente
) vigencia
WHERE private.puede_leer_indicador('reportes:disciplina', eu.unidad_negocio_id)
GROUP BY 1, 2, 3;

CREATE VIEW public.v_kpi_vacaciones WITH (security_invoker = true) AS
SELECT s.empleado_id, eu.unidad_negocio_id, s.anio_periodo, s.dias_corresponden,
  coalesce(sum(sq.dias) FILTER (WHERE sq.estado = 'APROBADA'), 0) AS aprobadas,
  coalesce(sum(sq.dias) FILTER (WHERE sq.estado = 'SOLICITADA'), 0) AS solicitadas,
  s.dias_corresponden - coalesce(sum(sq.dias) FILTER (WHERE sq.estado = 'APROBADA'), 0) AS pendientes
FROM public.vacaciones_saldos s
LEFT JOIN public.solicitudes_vacaciones sq ON sq.empleado_id = s.empleado_id AND sq.anio_periodo = s.anio_periodo
JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = s.empleado_id
  AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
WHERE private.puede_leer_indicador('reportes:vacaciones', eu.unidad_negocio_id)
GROUP BY s.empleado_id, eu.unidad_negocio_id, s.anio_periodo, s.dias_corresponden;

REVOKE ALL ON public.v_kpi_sueldos, public.v_dias_esperados, public.v_kpi_faltas, public.v_kpi_sanciones, public.v_kpi_vacaciones
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.v_kpi_sueldos, public.v_dias_esperados, public.v_kpi_faltas, public.v_kpi_sanciones, public.v_kpi_vacaciones
  TO rrhh_app;
