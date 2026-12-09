CREATE FUNCTION private.listar_legajos_para_invitar()
RETURNS TABLE (id text, legajo text, nombre text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT e.id::text, e.legajo, concat_ws(' ', e.apellido, e.nombres)
  FROM public.empleados e
  CROSS JOIN private.contexto_usuario() actor
  WHERE e.usuario_id IS NULL
    AND actor.usuario_activo AND actor.perfil_activo
    AND actor.perfil IN ('ADMIN', 'RRHH')
    AND 'usuarios:administrar' = ANY(actor.permisos)
    AND private.puede_leer_empleado(e.id, e.usuario_id)
  ORDER BY e.apellido, e.nombres, e.id
$$;

REVOKE ALL ON FUNCTION private.listar_legajos_para_invitar() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.listar_legajos_para_invitar() TO rrhh_app;
