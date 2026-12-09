-- UC-10: editar el nombre y corregir el precio vigente en el lugar (RN-CAT-07, RN-CAT-10).
-- Un precio cerrado sigue sin admitir cambios; el abierto se corrige solo si ninguna
-- línea de planilla lo usó. Para un importe nuevo con vigencia propia sigue UC-11.

CREATE OR REPLACE FUNCTION private.proteger_historial_categoria()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.vigente_hasta IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Cerrar el precio (UC-11) solo fija su fecha final, sin cambiar los datos históricos.
  IF NEW.vigente_hasta IS NOT NULL THEN
    IF (pg_catalog.to_jsonb(NEW) - 'vigente_hasta') IS DISTINCT FROM
        (pg_catalog.to_jsonb(OLD) - 'vigente_hasta') THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
    END IF;
    RETURN NEW;
  END IF;

  -- Corregir el precio abierto (UC-10): la categoría no cambia y un precio en uso no se corrige.
  IF NEW.categoria_id IS DISTINCT FROM OLD.categoria_id THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
  END IF;

  IF (NEW.importe, NEW.vigente_desde) IS DISTINCT FROM (OLD.importe, OLD.vigente_desde)
    AND EXISTS (
      SELECT 1 FROM public.lineas_planilla AS lp WHERE lp.categoria_precio_id = OLD.id
    ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-EN-USO';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.proteger_historial_categoria() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE FUNCTION private.precio_categoria_en_uso(objetivo bigint)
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
  RETURN EXISTS (
    SELECT 1 FROM public.lineas_planilla AS lp WHERE lp.categoria_precio_id = objetivo
  );
END;
$$;

REVOKE ALL ON FUNCTION private.precio_categoria_en_uso(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.precio_categoria_en_uso(bigint) TO rrhh_app;

GRANT UPDATE (nombre) ON public.categorias TO rrhh_app;
GRANT UPDATE (importe, vigente_desde) ON public.categoria_precios TO rrhh_app;

CREATE POLICY categorias_edicion ON public.categorias FOR UPDATE TO rrhh_app
  USING ((SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )))
  WITH CHECK ((SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )));

CREATE POLICY categoria_precios_correccion ON public.categoria_precios FOR UPDATE TO rrhh_app
  USING (vigente_hasta IS NULL AND EXISTS (
    SELECT 1 FROM public.categorias AS c WHERE c.id = categoria_precios.categoria_id
  ))
  WITH CHECK (vigente_hasta IS NULL AND EXISTS (
    SELECT 1 FROM public.categorias AS c WHERE c.id = categoria_precios.categoria_id
  ));
