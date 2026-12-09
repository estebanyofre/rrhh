CREATE FUNCTION private.revisar_justificacion(objetivo bigint, aprobar boolean, motivo text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  falta record;
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  motivo_limpio text := NULLIF(btrim(motivo), '');
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR actor.perfil NOT IN ('RRHH', 'JEFE_UNIDAD')
    OR NOT ('faltas:revisar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  SELECT f.empleado_id, f.estado_justificacion INTO falta
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE f.id = objetivo FOR UPDATE OF f FOR SHARE OF e;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u
    WHERE u.empleado_id = falta.empleado_id AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  ) THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  IF aprobar IS NULL OR falta.estado_justificacion <> 'PENDIENTE_REVISION' THEN
    RETURN 'FAL-TRANSICION-INVALIDA';
  END IF;
  IF NOT aprobar AND motivo_limpio IS NULL THEN RETURN 'FAL-MOTIVO-REQUERIDO'; END IF;

  UPDATE public.faltas
  SET estado_justificacion = (CASE WHEN aprobar THEN 'JUSTIFICADA' ELSE 'RECHAZADA' END)::public.estado_justificacion,
      motivo_rechazo = CASE WHEN aprobar THEN NULL ELSE motivo_limpio END,
      revisada_por = actor.id, revisada_en = statement_timestamp()
  WHERE id = objetivo;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.revisar_justificacion(bigint, boolean, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.revisar_justificacion(bigint, boolean, text) TO rrhh_app;
