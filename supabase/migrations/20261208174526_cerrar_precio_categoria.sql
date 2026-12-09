CREATE FUNCTION private.bloquear_categoria_para_precio(objetivo bigint)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'categorias:administrar' = ANY(actor.permisos)
  ) THEN
    RETURN false;
  END IF;
  PERFORM 1 FROM public.categorias WHERE id = objetivo FOR UPDATE;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION private.bloquear_categoria_para_precio(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.bloquear_categoria_para_precio(bigint) TO rrhh_app;

GRANT UPDATE (vigente_hasta), INSERT (motivo) ON public.categoria_precios TO rrhh_app;

CREATE POLICY categoria_precios_cierre ON public.categoria_precios FOR UPDATE TO rrhh_app
  USING (vigente_hasta IS NULL AND EXISTS (
    SELECT 1 FROM public.categorias AS c WHERE c.id = categoria_precios.categoria_id
  ))
  WITH CHECK (vigente_hasta IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.categorias AS c WHERE c.id = categoria_precios.categoria_id
  ));
