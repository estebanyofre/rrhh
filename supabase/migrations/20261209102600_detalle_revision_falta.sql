CREATE FUNCTION private.detalle_revision_falta(objetivo bigint)
RETURNS TABLE (estado text, justificacion text, motivo text, empleado text, tipo text, desde text, hasta text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT f.estado_justificacion::text, f.justificacion, f.motivo_rechazo,
    concat_ws(' ', e.apellido, e.nombres), t.nombre, f.fecha_desde::text, f.fecha_hasta::text
  FROM public.faltas f
  JOIN public.empleados e ON e.id = f.empleado_id
  JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
  CROSS JOIN private.contexto_usuario() actor
  CROSS JOIN (SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
  WHERE f.id = objetivo AND actor.usuario_activo AND actor.perfil_activo
    AND 'faltas:revisar' = ANY(actor.permisos)
    AND (actor.perfil = 'RRHH' OR (actor.perfil = 'JEFE_UNIDAD' AND EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio u
      WHERE u.empleado_id = e.id AND u.unidad_negocio_id::text = ANY(actor.unidades)
        AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
    )))
$$;

REVOKE ALL ON FUNCTION private.detalle_revision_falta(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.detalle_revision_falta(bigint) TO rrhh_app;
