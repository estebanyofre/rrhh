CREATE FUNCTION private.consultar_escala_antiguedad(empresa bigint)
RETURNS TABLE ("aniosDesde" smallint, "aniosHasta" smallint, dias smallint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.anios_desde, e.anios_hasta, e.dias
  FROM public.escalas_antiguedad e
  WHERE e.empresa_id = empresa AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  )
  ORDER BY e.anios_desde
$$;

REVOKE ALL ON FUNCTION private.consultar_escala_antiguedad(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_escala_antiguedad(bigint) TO rrhh_app;
