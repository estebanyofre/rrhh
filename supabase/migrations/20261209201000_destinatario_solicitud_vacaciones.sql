-- T7.2: destinatario del aviso de resolución (UC-25). Solo quien aprueba puede consultarlo.
CREATE FUNCTION private.destinatario_solicitud_vacaciones(solicitud bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:aprobar' = ANY(actor.permisos)) THEN
    RETURN NULL;
  END IF;

  SELECT v.* INTO sol FROM public.solicitudes_vacaciones v WHERE v.id = solicitud;
  IF NOT FOUND OR NOT private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, sol.empleado_id) THEN
    RETURN NULL;
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'email', coalesce(nullif(btrim(e.email), ''), u.email),
      'nombres', concat_ws(' ', e.nombres, e.apellido),
      'desde', sol.fecha_desde, 'hasta', sol.fecha_hasta, 'dias', sol.dias
    )
    FROM public.empleados e
    LEFT JOIN public.usuarios u ON u.id = e.usuario_id
    WHERE e.id = sol.empleado_id
  );
END;
$$;

REVOKE ALL ON FUNCTION private.destinatario_solicitud_vacaciones(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.destinatario_solicitud_vacaciones(bigint) TO rrhh_app;
