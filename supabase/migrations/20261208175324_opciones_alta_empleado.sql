CREATE FUNCTION private.opciones_alta_empleado()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'empresaId', e.id::text,
    'unidades', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', u.id::text, 'nombre', u.nombre) ORDER BY u.codigo, u.id)
      FROM public.unidades_negocio u WHERE u.empresa_id = e.id AND u.activa
        AND (actor.perfil <> 'JEFE_UNIDAD' OR u.id::text = ANY(actor.unidades))
    ), '[]'::jsonb),
    'categorias', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', c.id::text, 'nombre', c.nombre) ORDER BY c.codigo, c.id)
      FROM public.categorias c WHERE c.empresa_id = e.id AND c.activa
    ), '[]'::jsonb),
    'formasPago', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', f.id::text, 'nombre', f.nombre) ORDER BY f.codigo, f.id)
      FROM public.formas_pago f WHERE f.empresa_id = e.id AND f.activo
    ), '[]'::jsonb)
  )
  FROM private.contexto_usuario() AS actor CROSS JOIN public.empresas e
  WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
    AND (SELECT count(*) FROM public.empresas) = 1
$$;

REVOKE ALL ON FUNCTION private.opciones_alta_empleado() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.opciones_alta_empleado() TO rrhh_app;
