-- T6.2: datos operativos de Inicio; cada bloque aplica su permiso antes de devolver datos.
CREATE FUNCTION private.datos_inicio(periodo date, unidad bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH actor AS (
    SELECT a.* FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND a.perfil <> 'EMPLEADO'
  ), fechas AS (
    SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy,
      (periodo + interval '1 month - 1 day')::date AS fin
  ), unidades AS (
    SELECT u.id, u.nombre FROM public.unidades_negocio u CROSS JOIN actor a
    WHERE a.perfil <> 'JEFE_UNIDAD' OR u.id::text = ANY(a.unidades)
  ), asignaciones AS (
    SELECT eu.*, u.nombre AS unidad FROM public.empleado_unidad_negocio eu
    JOIN unidades u ON u.id = eu.unidad_negocio_id CROSS JOIN actor a
    WHERE (unidad IS NULL OR u.id = unidad)
      AND a.permisos && ARRAY['personal:leer','faltas:revisar','vacaciones:aprobar','vacaciones:leer','vacaciones:administrar']
  ), personal AS (
    SELECT e.*, eu.unidad_negocio_id, eu.unidad, eu.vigente_desde, eu.vigente_hasta
    FROM public.empleados e JOIN asignaciones eu ON eu.empleado_id = e.id
  ), meses AS (
    SELECT m::date AS inicio, (m + interval '1 month - 1 day')::date AS fin
    FROM generate_series(periodo::timestamp - interval '11 months', periodo::timestamp, interval '1 month') m
  ), serie AS (
    SELECT m.inicio AS mes,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_ingreso <= m.fin AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= m.fin)
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> m.fin) AS activos,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_ingreso BETWEEN m.inicio AND m.fin
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> e.fecha_ingreso) AS altas,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_egreso BETWEEN m.inicio AND m.fin
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> e.fecha_egreso) AS bajas
    FROM meses m LEFT JOIN personal e ON e.fecha_ingreso <= m.fin AND coalesce(e.fecha_egreso, m.fin) >= m.inicio
    CROSS JOIN actor a WHERE 'personal:leer' = ANY(a.permisos)
    GROUP BY m.inicio
  ), activos AS (
    SELECT e.unidad_negocio_id AS id, e.unidad AS nombre, count(*) AS cantidad
    FROM personal e CROSS JOIN fechas f CROSS JOIN actor a
    WHERE 'personal:leer' = ANY(a.permisos) AND e.fecha_ingreso <= f.fin AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= f.fin)
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> f.fin
    GROUP BY e.unidad_negocio_id, e.unidad
  ), personal_hoy AS (
    SELECT e.* FROM personal e CROSS JOIN fechas f
    WHERE e.fecha_ingreso <= f.hoy AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= f.hoy)
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> f.hoy
  ), planilla AS (
    SELECT pe.id, p.estado,
      (SELECT count(*) FROM public.lineas_planilla l WHERE l.planilla_id = p.id AND l.estado = 'BLOQUEADA'
        AND (unidad IS NULL OR l.unidad_negocio_id = unidad)) AS bloqueadas
    FROM public.periodos_liquidacion pe LEFT JOIN public.planillas p ON p.periodo_id = pe.id
    CROSS JOIN actor a
    WHERE pe.fecha_desde = periodo AND a.permisos && ARRAY['planilla:generar','planilla:pagar']
    ORDER BY pe.id LIMIT 1
  ), eventos AS (
    SELECT 'VACACIONES' AS tipo, s.fecha_desde AS fecha, concat_ws(' ', e.nombres, e.apellido) AS nombre
    FROM public.solicitudes_vacaciones s JOIN personal e ON e.id = s.empleado_id
    CROSS JOIN fechas f CROSS JOIN actor a
    WHERE a.permisos && ARRAY['vacaciones:leer','vacaciones:aprobar']
      AND s.estado = 'APROBADA' AND s.fecha_desde BETWEEN f.hoy AND f.hoy + 14
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> s.fecha_desde
    UNION ALL
    SELECT ef.tipo, actual.fecha, concat_ws(' ', e.nombres, e.apellido)
    FROM personal_hoy e CROSS JOIN fechas f CROSS JOIN actor a
    CROSS JOIN LATERAL (VALUES ('CUMPLEAÑOS', e.fecha_nacimiento), ('ANIVERSARIO', e.fecha_ingreso)) ef(tipo, origen)
    CROSS JOIN LATERAL (
      SELECT date_trunc('month', f.hoy::timestamp)::date
        + (least(extract(day FROM ef.origen)::integer,
          extract(day FROM date_trunc('month', f.hoy::timestamp) + interval '1 month - 1 day')::integer) - 1) AS fecha
    ) actual
    WHERE 'personal:leer' = ANY(a.permisos) AND extract(month FROM ef.origen) = extract(month FROM f.hoy)
      AND actual.fecha >= f.hoy AND (ef.tipo <> 'ANIVERSARIO' OR extract(year FROM ef.origen) < extract(year FROM f.hoy))
  )
  SELECT jsonb_build_object(
    'unidades', coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY nombre) FROM unidades u), '[]'::jsonb),
    'serie', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY mes) FROM serie s), '[]'::jsonb),
    'distribucion', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY nombre) FROM activos d), '[]'::jsonb),
    'umbral', (SELECT umbral_grupo_kpi FROM public.empresas ORDER BY id LIMIT 1),
    'planilla', (SELECT to_jsonb(p) FROM planilla p),
    'faltasPendientes', CASE WHEN 'faltas:revisar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM public.faltas f JOIN personal_hoy e ON e.id = f.empleado_id
      WHERE f.estado_justificacion = 'PENDIENTE_REVISION' AND f.fecha_desde <= fechas.fin AND f.fecha_hasta >= periodo
    ) END,
    'vacacionesPendientes', CASE WHEN 'vacaciones:aprobar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM public.solicitudes_vacaciones s JOIN personal_hoy e ON e.id = s.empleado_id WHERE s.estado = 'SOLICITADA'
    ) END,
    'pagoIncompleto', coalesce((SELECT jsonb_agg(e.id ORDER BY e.id) FROM personal_hoy e
      WHERE 'personal:escribir' = ANY(a.permisos)
        AND (nullif(btrim(e.cbu), '') IS NULL AND nullif(btrim(e.alias_bancario), '') IS NULL
          OR EXISTS (SELECT 1 FROM public.formas_pago fp WHERE fp.id = e.forma_pago_default_id
            AND ((fp.porcentaje_rd > 0 AND e.cuil IS NULL) OR (fp.porcentaje_mt > 0 AND e.cuit IS NULL))))), '[]'::jsonb),
    'saldosPendientes', CASE WHEN 'vacaciones:administrar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM personal_hoy e WHERE e.fecha_ingreso < make_date(extract(year FROM fechas.hoy)::integer, 1, 1)
      AND NOT EXISTS (SELECT 1 FROM public.vacaciones_saldos s WHERE s.empleado_id = e.id
        AND s.anio_periodo = extract(year FROM fechas.hoy)::integer - 1)
    ) END,
    'proximos', coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY fecha, nombre)
      FROM (SELECT * FROM eventos ORDER BY fecha, nombre LIMIT 15) v), '[]'::jsonb)
  )
  FROM actor a CROSS JOIN fechas
  WHERE unidad IS NULL OR a.perfil = 'JEFE_UNIDAD' AND unidad::text = ANY(a.unidades)
    OR a.perfil <> 'JEFE_UNIDAD' AND EXISTS (SELECT 1 FROM unidades u WHERE u.id = unidad);
$$;

REVOKE ALL ON FUNCTION private.datos_inicio(date, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.datos_inicio(date, bigint) TO rrhh_app;
