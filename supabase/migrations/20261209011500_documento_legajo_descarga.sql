CREATE FUNCTION private.documento_legajo_para_descarga(objetivo bigint, documento bigint)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT d.storage_path, d.nombre_archivo
  FROM public.empleado_documentos d
  JOIN public.empleados e ON e.id = d.empleado_id
  CROSS JOIN private.contexto_usuario() actor
  WHERE e.id = objetivo AND d.id = documento
    AND actor.usuario_activo AND actor.perfil_activo
    AND 'personal:leer' = ANY(actor.permisos)
    AND (
      e.usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid
      OR ('personal:escribir' = ANY(actor.permisos) AND private.puede_leer_empleado(e.id, e.usuario_id))
    )
$$;

REVOKE ALL ON FUNCTION private.documento_legajo_para_descarga(bigint, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.documento_legajo_para_descarga(bigint, bigint) TO rrhh_app;
