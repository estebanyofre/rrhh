GRANT UPDATE (nombre, actualizado_en) ON public.unidades_negocio TO rrhh_app;

CREATE POLICY unidades_negocio_edicion ON public.unidades_negocio FOR UPDATE TO rrhh_app
  USING (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
      AND (actor.perfil <> 'JEFE_UNIDAD' OR unidades_negocio.id::text = ANY(actor.unidades))
  ));
-- Al no declarar WITH CHECK, PostgreSQL reutiliza la expresión USING al validar la fila nueva.
