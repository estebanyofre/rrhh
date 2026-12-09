-- T4.3: solicitar vacaciones (UC-24 · RN-VAC-05/06/07) y consulta para el alta.

CREATE FUNCTION private.solicitar_vacaciones(objetivo bigint, periodo integer, desde date, hasta date, comentario text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  correspon integer;
  aprobados integer;
  dias integer;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:solicitar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  IF desde IS NULL OR hasta IS NULL OR hasta < desde THEN RETURN 'VAC-FECHAS-INVALIDAS'; END IF;
  dias := (hasta - desde) + 1;
  IF dias < 1 THEN RETURN 'VAC-FECHAS-INVALIDAS'; END IF;
  IF periodo IS NULL OR hoy < make_date(periodo + 1, 1, 1) THEN RETURN 'VAC-PERIODO-NO-DISPONIBLE'; END IF;

  SELECT e.id, e.usuario_id INTO empleado FROM public.empleados e WHERE e.id = objetivo;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  IF actor.perfil = 'EMPLEADO' AND empleado.usuario_id IS DISTINCT FROM actor.id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF actor.perfil NOT IN ('EMPLEADO', 'ADMIN', 'RRHH') THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  SELECT s.dias_corresponden INTO correspon
  FROM public.vacaciones_saldos s
  WHERE s.empleado_id = objetivo AND s.anio_periodo = periodo;
  IF NOT FOUND THEN RETURN 'VAC-SALDO-NO-CALCULADO'; END IF;

  SELECT COALESCE(sum(v.dias), 0)::integer INTO aprobados
  FROM public.solicitudes_vacaciones v
  WHERE v.empleado_id = objetivo AND v.anio_periodo = periodo AND v.estado = 'APROBADA';
  IF dias > correspon - aprobados THEN RETURN 'VAC-SALDO-INSUFICIENTE'; END IF;

  INSERT INTO public.solicitudes_vacaciones (
    empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado, comentario_solicitud
  ) VALUES (
    objetivo, periodo::smallint, desde, hasta, dias::smallint, 'SOLICITADA', NULLIF(btrim(coalesce(comentario, '')), '')
  );
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.vacaciones_para_solicitar(objetivo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:solicitar' = ANY(actor.permisos) OR 'vacaciones:aprobar' = ANY(actor.permisos)) THEN
    RETURN NULL;
  END IF;

  SELECT e.* INTO empleado FROM public.empleados e
  WHERE e.id = COALESCE(objetivo, (SELECT x.id FROM public.empleados x WHERE x.usuario_id = actor.id LIMIT 1));
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF actor.perfil = 'EMPLEADO' AND empleado.usuario_id IS DISTINCT FROM actor.id THEN RETURN NULL; END IF;
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u
    WHERE u.empleado_id = empleado.id AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  ) THEN RETURN NULL; END IF;
  IF actor.perfil NOT IN ('EMPLEADO', 'JEFE_UNIDAD', 'ADMIN', 'RRHH') THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'empleado', jsonb_build_object(
      'id', empleado.id, 'legajo', empleado.legajo,
      'apellido', empleado.apellido, 'nombres', empleado.nombres
    ),
    'saldos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'anioPeriodo', s.anio_periodo,
        'diasCorresponden', s.dias_corresponden,
        'diasUsados', COALESCE(a.usados, 0),
        'diasPendientes', GREATEST(s.dias_corresponden::integer - COALESCE(a.usados, 0), 0),
        'disponible', hoy >= make_date(s.anio_periodo + 1, 1, 1)
      ) ORDER BY s.anio_periodo DESC)
      FROM public.vacaciones_saldos s
      LEFT JOIN LATERAL (
        SELECT COALESCE(sum(v.dias), 0)::integer AS usados
        FROM public.solicitudes_vacaciones v
        WHERE v.empleado_id = s.empleado_id AND v.anio_periodo = s.anio_periodo AND v.estado = 'APROBADA'
      ) a ON true
      WHERE s.empleado_id = empleado.id
    ), '[]'::jsonb),
    'solicitudes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', v.id, 'anioPeriodo', v.anio_periodo,
        'desde', v.fecha_desde, 'hasta', v.fecha_hasta, 'dias', v.dias,
        'estado', v.estado, 'comentario', v.comentario_solicitud
      ) ORDER BY v.fecha_desde DESC, v.id DESC)
      FROM public.solicitudes_vacaciones v
      WHERE v.empleado_id = empleado.id
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION private.solicitar_vacaciones(bigint, integer, date, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.vacaciones_para_solicitar(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.solicitar_vacaciones(bigint, integer, date, date, text) TO rrhh_app;
GRANT EXECUTE ON FUNCTION private.vacaciones_para_solicitar(bigint) TO rrhh_app;
