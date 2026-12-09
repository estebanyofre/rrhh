CREATE FUNCTION private.listar_usuarios()
RETURNS TABLE (
  id uuid, nombre text, email text, perfil text, unidades text[], activo boolean, ultimo_acceso_en text
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id, coalesce(nullif(trim(u.nombres || ' ' || u.apellido), ''), u.email),
    u.email, p.codigo, ARRAY(
      SELECT un.nombre
      FROM public.usuario_unidad_negocio AS asignacion
      JOIN public.unidades_negocio AS un ON un.id = asignacion.unidad_negocio_id
      WHERE asignacion.usuario_id = u.id
      ORDER BY un.codigo, un.id
    ), u.activo, coalesce(a.last_sign_in_at, u.ultimo_acceso_en)::text
  FROM public.usuarios AS u
  JOIN public.perfiles AS p ON p.id = u.perfil_id
  JOIN auth.users AS a ON a.id = u.id
  WHERE EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS operador
    WHERE operador.usuario_activo AND operador.perfil_activo
      AND operador.perfil IN ('ADMIN', 'RRHH')
      AND 'usuarios:administrar' = ANY(operador.permisos)
  )
  ORDER BY u.apellido, u.nombres, u.id
$$;

REVOKE ALL ON FUNCTION private.listar_usuarios() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_usuarios() TO rrhh_app;
