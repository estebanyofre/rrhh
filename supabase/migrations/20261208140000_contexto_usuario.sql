-- Contexto del usuario para armar la sesión de la aplicación.
-- Es SECURITY DEFINER porque `rrhh_app` no tiene acceso directo a las tablas
-- de identidad: la función devuelve únicamente la fila del usuario fijado en
-- `app.usuario_id`, que el servidor deriva de una sesión ya verificada.
CREATE FUNCTION private.contexto_usuario()
RETURNS TABLE (
  id uuid,
  email text,
  nombres text,
  apellido text,
  perfil text,
  perfil_activo boolean,
  usuario_activo boolean,
  permisos text[],
  unidades text[]
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    u.id,
    u.email,
    u.nombres,
    u.apellido,
    p.codigo,
    p.activo,
    u.activo,
    COALESCE((
      SELECT array_agg(perm.codigo ORDER BY perm.codigo)
      FROM public.perfil_permisos AS pp
      JOIN public.permisos AS perm ON perm.id = pp.permiso_id
      WHERE pp.perfil_id = p.id
    ), ARRAY[]::text[]),
    COALESCE((
      SELECT array_agg(uun.unidad_negocio_id::text ORDER BY uun.unidad_negocio_id)
      FROM public.usuario_unidad_negocio AS uun
      WHERE uun.usuario_id = u.id
    ), ARRAY[]::text[])
  FROM public.usuarios AS u
  JOIN public.perfiles AS p ON p.id = u.perfil_id
  WHERE u.id::text = pg_catalog.current_setting('app.usuario_id', true)
$$;

REVOKE ALL ON FUNCTION private.contexto_usuario() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.contexto_usuario() TO rrhh_app;
