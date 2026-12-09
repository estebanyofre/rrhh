GRANT INSERT (empresa_id, codigo, nombre) ON public.unidades_negocio TO rrhh_app;

CREATE POLICY unidades_negocio_alta ON public.unidades_negocio FOR INSERT TO rrhh_app
  WITH CHECK ((
    SELECT EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS actor
      WHERE actor.usuario_activo AND actor.perfil_activo
        AND 'organizacion:administrar' = ANY(actor.permisos)
    )
  ));
