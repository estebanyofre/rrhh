-- TK-71 · UC-24/25/84 (RN-VAC-05/06/17/18, ADR 0028): vacaciones según la
-- LCT arts. 150–155. La escala inicial pasa a los límites del art. 150
-- (0–5→14, 6–10→21, 11–20→28, 21+→35) solo para empresas nuevas; el goce
-- entra en la ventana 1 oct–30 abr con excepción documentada, cada tramo
-- dura al menos 7 días corridos y la aprobación registra el aviso escrito.

ALTER TABLE public.solicitudes_vacaciones
  ADD COLUMN excepcion text,
  ADD COLUMN aviso_fecha date,
  ADD COLUMN aviso_medio text,
  ADD CONSTRAINT solicitudes_vacaciones_aviso_completo
    CHECK (aviso_fecha IS NULL = (aviso_medio IS NULL OR btrim(aviso_medio) = ''));--> statement-breakpoint

-- TK-71 · LCT art. 150: límites de la escala inicial (solo empresas nuevas;
-- las escalas ya cargadas quedan como las configuró cada empresa vía UC-22).
CREATE OR REPLACE FUNCTION private.cargar_escala_antiguedad_inicial(empresa bigint)
RETURNS void LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
  SELECT empresa, tramo.anios_desde, tramo.anios_hasta, tramo.dias
  FROM (VALUES (0::smallint, 5::smallint, 14::smallint), (6, 10, 21), (11, 20, 28), (21, NULL, 35))
    AS tramo(anios_desde, anios_hasta, dias)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.escalas_antiguedad s WHERE s.empresa_id = empresa
  );
$$;--> statement-breakpoint

-- TK-71 · RN-VAC-05/06 (UC-24): la solicitud suma la excepción documentada y
-- valida la ventana de goce (1 oct–30 abr) y el tramo mínimo de 7 días.
DROP FUNCTION IF EXISTS private.solicitar_vacaciones(bigint, integer, date, date, text);--> statement-breakpoint

CREATE FUNCTION private.solicitar_vacaciones(
  objetivo bigint, periodo integer, desde date, hasta date, comentario text, excepcion text
)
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
  IF NULLIF(btrim(coalesce(excepcion, '')), '') IS NULL THEN
    IF desde < make_date(periodo, 10, 1) OR hasta > make_date(periodo + 1, 4, 30) THEN
      RETURN 'VAC-FUERA-DE-VENTANA';
    END IF;
    IF dias < 7 THEN RETURN 'VAC-TRAMO-MENOR-A-SIETE'; END IF;
  END IF;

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
    empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado, comentario_solicitud,
    excepcion, solicitada_por, solicitada_en
  ) VALUES (
    objetivo, periodo::smallint, desde, hasta, dias::smallint, 'SOLICITADA',
    NULLIF(btrim(coalesce(comentario, '')), ''),
    NULLIF(btrim(coalesce(excepcion, '')), ''), actor.id, now()
  );
  RETURN NULL;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.solicitar_vacaciones(bigint, integer, date, date, text, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.solicitar_vacaciones(bigint, integer, date, date, text, text)
  TO rrhh_app;--> statement-breakpoint

-- TK-71 · RN-VAC-17 (UC-25): al aprobar se registra el aviso escrito del
-- inicio (fecha y medio). Sin aviso cargado quedan ambos en NULL.
DROP FUNCTION IF EXISTS private.aprobar_solicitud_vacaciones(bigint);--> statement-breakpoint

CREATE FUNCTION private.aprobar_solicitud_vacaciones(solicitud bigint, aviso_fecha_in date, aviso_medio_in text)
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
  IF (aviso_fecha_in IS NULL) <> (NULLIF(btrim(coalesce(aviso_medio_in, '')), '') IS NULL) THEN
    RETURN 'VAC-AVISO-MEDIO-REQUERIDO';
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
  SET estado = 'APROBADA', revisada_por = actor.id, revisada_en = now(), motivo_rechazo = NULL,
      aviso_fecha = aviso_fecha_in, aviso_medio = NULLIF(btrim(coalesce(aviso_medio_in, '')), '')
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.aprobar_solicitud_vacaciones(bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.aprobar_solicitud_vacaciones(bigint, date, text)
  TO rrhh_app;--> statement-breakpoint

-- TK-71 · RN-VAC-18 (UC-84): novedad verificable de inicio de goce. Lista las
-- vacaciones aprobadas que comienzan en el período, para pagar la retribución
-- al inicio (LCT art. 155) sin liquidar oficialmente.
CREATE FUNCTION private.novedades_inicio_vacaciones(desde date, hasta date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'vacaciones:administrar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;
  IF desde IS NULL OR hasta IS NULL OR hasta < desde THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'empleadoId', v.empleado_id, 'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
      'anioPeriodo', v.anio_periodo, 'desde', v.fecha_desde, 'hasta', v.fecha_hasta, 'dias', v.dias
    ) ORDER BY v.fecha_desde, e.apellido, e.nombres)
    FROM public.solicitudes_vacaciones v
    JOIN public.empleados e ON e.id = v.empleado_id
    WHERE v.estado = 'APROBADA'
      AND e.empresa_id = private.empresa_activa_id()
      AND v.fecha_desde BETWEEN desde AND hasta
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.novedades_inicio_vacaciones(date, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.novedades_inicio_vacaciones(date, date)
  TO rrhh_app;--> statement-breakpoint
