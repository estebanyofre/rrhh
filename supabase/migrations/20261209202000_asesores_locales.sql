-- T7.3 (asesores locales): extensión fuera de public y WITH CHECK explícito.
ALTER EXTENSION btree_gist SET SCHEMA extensions;

DROP POLICY unidades_negocio_edicion ON public.unidades_negocio;
CREATE POLICY unidades_negocio_edicion ON public.unidades_negocio FOR UPDATE TO rrhh_app
  USING (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
      AND (actor.perfil <> 'JEFE_UNIDAD' OR unidades_negocio.id::text = ANY(actor.unidades))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
      AND (actor.perfil <> 'JEFE_UNIDAD' OR unidades_negocio.id::text = ANY(actor.unidades))
  ));
