-- T4.4: aprobar, rechazar y cancelar solicitudes de vacaciones (UC-25/26 · RN-VAC-08 a 11).

CREATE FUNCTION private.validar_transicion_solicitud_vacaciones()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.estado IS DISTINCT FROM NEW.estado AND NOT (
    (OLD.estado = 'SOLICITADA' AND NEW.estado IN ('APROBADA', 'RECHAZADA', 'CANCELADA'))
    OR (OLD.estado = 'APROBADA' AND NEW.estado = 'CANCELADA')
  ) THEN
    RAISE EXCEPTION 'Transición de estado inválida: % -> %', OLD.estado, NEW.estado
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER solicitudes_vacaciones_transiciones
BEFORE UPDATE OF estado ON public.solicitudes_vacaciones
FOR EACH ROW EXECUTE FUNCTION private.validar_transicion_solicitud_vacaciones();

CREATE FUNCTION private.alcance_solicitud_vacaciones(perfil text, usuario uuid, unidades text[], empleado bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE perfil
    WHEN 'EMPLEADO' THEN EXISTS (
      SELECT 1 FROM public.empleados e WHERE e.id = empleado AND e.usuario_id = usuario)
    WHEN 'JEFE_UNIDAD' THEN EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio u
      WHERE u.empleado_id = empleado AND u.unidad_negocio_id::text = ANY(unidades)
        AND u.vigente_desde <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
        AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date))
    ELSE perfil IN ('ADMIN', 'RRHH')
  END
$$;

REVOKE ALL ON FUNCTION private.validar_transicion_solicitud_vacaciones()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.alcance_solicitud_vacaciones(text, uuid, text[], bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE FUNCTION private.aprobar_solicitud_vacaciones(solicitud bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
  correspon integer;
  aprobados integer;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:aprobar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT v.* INTO sol FROM public.solicitudes_vacaciones v WHERE v.id = solicitud FOR UPDATE;
  IF NOT FOUND THEN RETURN 'VAC-SOLICITUD-NO-ENCONTRADA'; END IF;
  IF NOT private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, sol.empleado_id) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF sol.estado <> 'SOLICITADA' THEN RETURN 'VAC-TRANSICION-INVALIDA'; END IF;

  -- RN-VAC-08: el saldo queda bloqueado mientras se verifica.
  SELECT s.dias_corresponden INTO correspon
  FROM public.vacaciones_saldos s
  WHERE s.empleado_id = sol.empleado_id AND s.anio_periodo = sol.anio_periodo
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'VAC-SALDO-NO-CALCULADO'; END IF;

  SELECT COALESCE(sum(v.dias), 0)::integer INTO aprobados
  FROM public.solicitudes_vacaciones v
  WHERE v.empleado_id = sol.empleado_id AND v.anio_periodo = sol.anio_periodo
    AND v.estado = 'APROBADA' AND v.id <> sol.id;
  IF sol.dias > correspon - aprobados THEN RETURN 'VAC-SALDO-INSUFICIENTE'; END IF;

  -- RN-VAC-09: dos aprobadas del mismo empleado no se superponen.
  IF EXISTS (
    SELECT 1 FROM public.solicitudes_vacaciones v
    WHERE v.empleado_id = sol.empleado_id AND v.estado = 'APROBADA' AND v.id <> sol.id
      AND v.fecha_desde <= sol.fecha_hasta AND sol.fecha_desde <= v.fecha_hasta
  ) THEN
    RETURN 'VAC-SOLAPADA';
  END IF;

  UPDATE public.solicitudes_vacaciones
  SET estado = 'APROBADA', revisada_por = actor.id, revisada_en = now(), motivo_rechazo = NULL
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.rechazar_solicitud_vacaciones(solicitud bigint, motivo text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:aprobar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF NULLIF(btrim(coalesce(motivo, '')), '') IS NULL THEN RETURN 'VAC-MOTIVO-REQUERIDO'; END IF;

  SELECT v.* INTO sol FROM public.solicitudes_vacaciones v WHERE v.id = solicitud FOR UPDATE;
  IF NOT FOUND THEN RETURN 'VAC-SOLICITUD-NO-ENCONTRADA'; END IF;
  IF NOT private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, sol.empleado_id) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF sol.estado <> 'SOLICITADA' THEN RETURN 'VAC-TRANSICION-INVALIDA'; END IF;

  UPDATE public.solicitudes_vacaciones
  SET estado = 'RECHAZADA', motivo_rechazo = btrim(motivo),
      revisada_por = actor.id, revisada_en = now()
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.cancelar_solicitud_vacaciones(solicitud bigint, comentario text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:solicitar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT v.* INTO sol FROM public.solicitudes_vacaciones v WHERE v.id = solicitud FOR UPDATE;
  IF NOT FOUND THEN RETURN 'VAC-SOLICITUD-NO-ENCONTRADA'; END IF;
  IF NOT private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, sol.empleado_id) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  -- RN-VAC-11: el propio empleado cancela una aprobada solo antes del inicio; RRHH, siempre.
  IF sol.estado = 'APROBADA' AND actor.perfil = 'EMPLEADO' AND hoy >= sol.fecha_desde THEN
    RETURN 'VAC-TRANSICION-INVALIDA';
  END IF;
  IF sol.estado NOT IN ('SOLICITADA', 'APROBADA') THEN RETURN 'VAC-TRANSICION-INVALIDA'; END IF;

  UPDATE public.solicitudes_vacaciones
  SET estado = 'CANCELADA', cancelada_por = actor.id, cancelada_en = now(),
      comentario_cancelacion = NULLIF(btrim(coalesce(comentario, '')), '')
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.solicitudes_en_revision(pestania text)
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
     OR NOT ('vacaciones:aprobar' = ANY(actor.permisos)) THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', v.id, 'empleadoId', v.empleado_id,
      'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
      'unidad', COALESCE((
        SELECT min(un.nombre) FROM public.empleado_unidad_negocio u2
        JOIN public.unidades_negocio un ON un.id = u2.unidad_negocio_id
        WHERE u2.empleado_id = e.id AND u2.vigente_desde <= hoy
          AND (u2.vigente_hasta IS NULL OR u2.vigente_hasta >= hoy)), ''),
      'anioPeriodo', v.anio_periodo,
      'desde', v.fecha_desde, 'hasta', v.fecha_hasta, 'dias', v.dias,
      'estado', v.estado, 'comentario', v.comentario_solicitud,
      'motivoRechazo', v.motivo_rechazo
    ) ORDER BY v.fecha_desde, v.id)
    FROM public.solicitudes_vacaciones v
    JOIN public.empleados e ON e.id = v.empleado_id
    WHERE (CASE pestania
             WHEN 'pendientes' THEN v.estado = 'SOLICITADA'
             WHEN 'aprobadas' THEN v.estado = 'APROBADA'
             ELSE v.estado IN ('RECHAZADA', 'CANCELADA')
           END)
      AND private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, v.empleado_id)
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION private.aprobar_solicitud_vacaciones(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.rechazar_solicitud_vacaciones(bigint, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.cancelar_solicitud_vacaciones(bigint, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.solicitudes_en_revision(text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.aprobar_solicitud_vacaciones(bigint) TO rrhh_app;
GRANT EXECUTE ON FUNCTION private.rechazar_solicitud_vacaciones(bigint, text) TO rrhh_app;
GRANT EXECUTE ON FUNCTION private.cancelar_solicitud_vacaciones(bigint, text) TO rrhh_app;
GRANT EXECUTE ON FUNCTION private.solicitudes_en_revision(text) TO rrhh_app;
