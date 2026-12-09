CREATE FUNCTION private.borrar_falta(objetivo bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado bigint;
  rutas jsonb;
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR actor.perfil NOT IN ('RRHH', 'JEFE_UNIDAD')
    OR NOT ('faltas:revisar' = ANY(actor.permisos)) THEN
    RETURN jsonb_build_object('error', 'AUT-SIN-PERMISO');
  END IF;

  SELECT f.empleado_id INTO empleado
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE f.id = objetivo FOR UPDATE OF f FOR SHARE OF e;
  IF NOT FOUND OR (actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u
    WHERE u.empleado_id = empleado AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  )) THEN RETURN jsonb_build_object('error', 'AUT-FUERA-DE-ALCANCE'); END IF;

  -- T5.7 incorpora la verificación de períodos pagados antes del DELETE.
  SELECT COALESCE(jsonb_agg(storage_path ORDER BY id), '[]'::jsonb) INTO rutas
  FROM public.falta_adjuntos WHERE falta_id = objetivo;
  DELETE FROM public.faltas WHERE id = objetivo;
  RETURN jsonb_build_object('rutas', rutas);
END;
$$;

REVOKE ALL ON FUNCTION private.borrar_falta(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.borrar_falta(bigint) TO rrhh_app;
