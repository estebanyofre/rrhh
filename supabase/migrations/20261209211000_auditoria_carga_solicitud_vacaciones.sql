-- M1.4: auditoría de la carga de una solicitud de vacaciones (UC-24 · RN-AUD-02).
-- Hasta acá la fila guardaba quién revisó y quién canceló, pero no quién la
-- cargó: cuando Admin o RRHH cargan para otro empleado no quedaba el actor.
-- `solicitada_por`/`solicitada_en` siguen el mismo patrón que `revisada_por` y
-- `cancelada_por`. Las solicitudes anteriores a esta migración quedan en NULL:
-- no se inventa quién las cargó. Sin grants nuevos sobre la tabla: `rrhh_app`
-- sigue sin acceso directo y escribe solo vía `private.solicitar_vacaciones`.

ALTER TABLE public.solicitudes_vacaciones
  ADD COLUMN solicitada_por uuid REFERENCES public.usuarios(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD COLUMN solicitada_en timestamptz;

CREATE INDEX idx_solicitudes_vacaciones_solicitada_por
  ON public.solicitudes_vacaciones (solicitada_por);

CREATE OR REPLACE FUNCTION private.solicitar_vacaciones(objetivo bigint, periodo integer, desde date, hasta date, comentario text)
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
    empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado, comentario_solicitud,
    solicitada_por, solicitada_en
  ) VALUES (
    objetivo, periodo::smallint, desde, hasta, dias::smallint, 'SOLICITADA',
    NULLIF(btrim(coalesce(comentario, '')), ''), actor.id, now()
  );
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.solicitar_vacaciones(bigint, integer, date, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.solicitar_vacaciones(bigint, integer, date, date, text) TO rrhh_app;
