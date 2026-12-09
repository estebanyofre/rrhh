CREATE FUNCTION private.puede_leer_certificados_falta(objetivo bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
    CROSS JOIN private.contexto_usuario() actor
    WHERE f.id = objetivo AND actor.usuario_activo AND actor.perfil_activo
      AND 'disciplina:leer' = ANY(actor.permisos)
      AND (actor.perfil = 'RRHH' OR e.usuario_id = actor.id)
  )
$$;

CREATE FUNCTION private.certificados_de_falta(objetivo bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object('estado', f.estado_justificacion, 'archivos', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', a.id::text, 'nombre', a.nombre_archivo) ORDER BY a.id)
    FROM public.falta_adjuntos a WHERE a.falta_id = f.id
  ), '[]'::jsonb))
  FROM public.faltas f WHERE f.id = objetivo AND private.puede_leer_certificados_falta(objetivo)
$$;

CREATE FUNCTION private.certificado_falta_para_enlace(objetivo bigint, adjunto bigint)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT storage_path, nombre_archivo FROM public.falta_adjuntos
  WHERE falta_id = objetivo AND id = adjunto AND private.puede_leer_certificados_falta(objetivo)
$$;

REVOKE ALL ON FUNCTION private.puede_leer_certificados_falta(bigint), private.certificados_de_falta(bigint),
  private.certificado_falta_para_enlace(bigint, bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.certificados_de_falta(bigint), private.certificado_falta_para_enlace(bigint, bigint) TO rrhh_app;
