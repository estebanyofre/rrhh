-- T4.5: calendario mensual de vacaciones (UC-27).

CREATE FUNCTION private.calendario_vacaciones(desde date, hasta date, unidad bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:leer' = ANY(actor.permisos))
     OR actor.perfil NOT IN ('ADMIN', 'RRHH', 'FINANZAS', 'JEFE_UNIDAD') THEN
    RETURN NULL;
  END IF;
  IF desde IS NULL OR hasta IS NULL OR hasta < desde THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'solicitudes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', v.id, 'empleadoId', v.empleado_id,
        'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
        'desde', v.fecha_desde, 'hasta', v.fecha_hasta, 'dias', v.dias,
        'estado', v.estado, 'anioPeriodo', v.anio_periodo
      ) ORDER BY e.apellido, e.nombres, v.fecha_desde)
      FROM public.solicitudes_vacaciones v
      JOIN public.empleados e ON e.id = v.empleado_id
      WHERE v.estado IN ('APROBADA', 'SOLICITADA')
        AND v.fecha_desde <= hasta AND v.fecha_hasta >= desde
        AND CASE actor.perfil
              WHEN 'JEFE_UNIDAD' THEN EXISTS (
                SELECT 1 FROM public.empleado_unidad_negocio u
                WHERE u.empleado_id = e.id
                  AND (unidad IS NULL OR u.unidad_negocio_id = unidad)
                  AND u.unidad_negocio_id::text = ANY(actor.unidades)
                  AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy))
              ELSE unidad IS NULL OR EXISTS (
                SELECT 1 FROM public.empleado_unidad_negocio u
                WHERE u.empleado_id = e.id AND u.unidad_negocio_id = unidad
                  AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy))
            END
    ), '[]'::jsonb),
    'ausenciasPorDia', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('fecha', serie_dia::date, 'cantidad', COALESCE(c.cantidad, 0))
        ORDER BY serie_dia::date)
      FROM generate_series(desde, hasta, interval '1 day') serie_dia
      LEFT JOIN (
        SELECT (v.fecha_desde + (g || ' days')::interval)::date AS dia_f, count(DISTINCT v.empleado_id)::integer AS cantidad
        FROM public.solicitudes_vacaciones v
        JOIN public.empleados e ON e.id = v.empleado_id
        CROSS JOIN generate_series(0, v.dias - 1) g
        WHERE v.estado = 'APROBADA'
          AND v.fecha_desde <= hasta AND v.fecha_hasta >= desde
          AND CASE actor.perfil
                WHEN 'JEFE_UNIDAD' THEN EXISTS (
                  SELECT 1 FROM public.empleado_unidad_negocio u
                  WHERE u.empleado_id = e.id
                    AND (unidad IS NULL OR u.unidad_negocio_id = unidad)
                    AND u.unidad_negocio_id::text = ANY(actor.unidades)
                    AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy))
                ELSE unidad IS NULL OR EXISTS (
                  SELECT 1 FROM public.empleado_unidad_negocio u
                  WHERE u.empleado_id = e.id AND u.unidad_negocio_id = unidad
                    AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy))
              END
        GROUP BY 1
      ) c ON c.dia_f = serie_dia::date
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION private.calendario_vacaciones(date, date, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.calendario_vacaciones(date, date, bigint) TO rrhh_app;
