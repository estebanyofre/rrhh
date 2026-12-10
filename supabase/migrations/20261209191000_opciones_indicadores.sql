CREATE FUNCTION private.opciones_indicadores()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'unidades', coalesce((SELECT jsonb_agg(jsonb_build_object('id', u.id, 'nombre', u.nombre) ORDER BY u.nombre, u.id)
      FROM public.unidades_negocio u WHERE a.perfil <> 'JEFE_UNIDAD' OR u.id::text = ANY(a.unidades)), '[]'::jsonb),
    'categorias', CASE WHEN 'reportes:sueldos' = ANY(a.permisos) THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre) ORDER BY c.nombre, c.id) FROM public.categorias c
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'formas', CASE WHEN 'reportes:sueldos' = ANY(a.permisos) THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre) ORDER BY f.nombre, f.id) FROM public.formas_pago f
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'niveles', CASE WHEN 'reportes:disciplina' = ANY(a.permisos) THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', n.id, 'nombre', n.nombre) ORDER BY n.nombre, n.id) FROM public.niveles_sancion n
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'tipos', CASE WHEN 'reportes:disciplina' = ANY(a.permisos) THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre) ORDER BY t.nombre, t.id) FROM public.tipos_falta t
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'umbral', coalesce((SELECT max(umbral_grupo_kpi) FROM public.empresas), 3),
    'umbralRiesgo', coalesce((SELECT max(umbral_sanciones_riesgo) FROM public.empresas), 3)
  )
  FROM private.contexto_usuario() a
  WHERE a.usuario_activo AND a.perfil_activo
    AND a.permisos && ARRAY['reportes:sueldos', 'reportes:disciplina', 'reportes:vacaciones'];
$$;

REVOKE ALL ON FUNCTION private.opciones_indicadores() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.opciones_indicadores() TO rrhh_app;

-- El promedio y la mediana del intervalo se calculan sobre las líneas y no sobre promedios mensuales.
GRANT SELECT (empleado_id) ON public.lineas_planilla TO rrhh_app;
GRANT SELECT (fecha_desde, fecha_hasta) ON public.solicitudes_vacaciones TO rrhh_app;
CREATE POLICY indicadores_solicitudes_programadas ON public.solicitudes_vacaciones FOR SELECT TO rrhh_app
  USING (estado = 'APROBADA' AND private.empleado_en_indicador('reportes:vacaciones', empleado_id, fecha_desde));

CREATE FUNCTION private.sueldos_indicadores(desde date, hasta date, unidad bigint, categoria bigint, forma bigint)
RETURNS TABLE (corte text, grupo text, protegido boolean, valores jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  WITH configuracion AS (
    SELECT (private.opciones_indicadores()->>'umbral')::integer AS umbral
  ), datos AS (
    SELECT make_date(pe.anio, pe.mes, 1) AS mes, l.unidad_negocio_id, l.categoria_id, l.empleado_id,
      l.costo_laboral, l.neto_pagar, l.total_aportes, l.total_contribuciones, l.monto_monotributo
    FROM public.lineas_planilla l JOIN public.planillas p ON p.id = l.planilla_id
    JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
    WHERE p.estado = 'PAGADA' AND private.puede_leer_indicador('reportes:sueldos', l.unidad_negocio_id)
      AND make_date(pe.anio, pe.mes, 1) >= desde AND make_date(pe.anio, pe.mes, 1) < hasta
      AND (unidad IS NULL OR l.unidad_negocio_id = unidad)
      AND (categoria IS NULL OR l.categoria_id = categoria) AND (forma IS NULL OR l.forma_pago_id = forma)
  ), agregados AS (
    SELECT CASE WHEN grouping(mes) = 0 THEN 'tiempo' WHEN grouping(unidad_negocio_id) = 0 THEN 'unidad'
      WHEN grouping(categoria_id) = 0 THEN 'categoria' ELSE 'total' END AS corte,
      coalesce(to_char(mes, 'YYYY-MM'), unidad_negocio_id::text,
        CASE WHEN grouping(categoria_id) = 0 THEN coalesce(categoria_id::text, 'sin-categoria') ELSE 'Total' END) AS grupo,
      count(DISTINCT empleado_id) AS empleados,
      sum(costo_laboral) AS costo, sum(neto_pagar) AS neto, sum(total_aportes) AS aportes,
      sum(total_contribuciones) AS contribuciones, sum(monto_monotributo) AS monotributo,
      round(avg(neto_pagar), 2) AS medio,
      round((percentile_cont(0.5) WITHIN GROUP (ORDER BY neto_pagar))::numeric, 2) AS mediano
    FROM datos GROUP BY GROUPING SETS ((), (mes), (unidad_negocio_id), (categoria_id))
  )
  SELECT a.corte, a.grupo, empleados > 0 AND empleados < c.umbral,
    CASE WHEN empleados < coalesce(c.umbral, 3) THEN jsonb_build_array(empleados, NULL, NULL, NULL, NULL, NULL, NULL, NULL)
      ELSE jsonb_build_array(empleados, costo, neto, aportes, contribuciones, monotributo, medio, mediano) END
  FROM agregados a CROSS JOIN configuracion c ORDER BY a.corte, a.grupo;
$$;

REVOKE ALL ON FUNCTION private.sueldos_indicadores(date, date, bigint, bigint, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.sueldos_indicadores(date, date, bigint, bigint, bigint) TO rrhh_app;
