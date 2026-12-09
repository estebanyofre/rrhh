GRANT UPDATE (activa) ON public.categorias TO rrhh_app;
CREATE POLICY categorias_desactivacion ON public.categorias FOR UPDATE TO rrhh_app
  USING ((SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )))
  WITH CHECK (NOT activa AND (SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )));

CREATE FUNCTION private.proteger_categoria_con_empleados()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.empleado_categorias ec
    WHERE ec.categoria_id = OLD.id
      AND ec.vigente_desde <= hoy
      AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= hoy)
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      CONSTRAINT = 'categorias_sin_empleados_vigentes',
      MESSAGE = 'CAT-CON-EMPLEADOS';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.proteger_categoria_con_empleados()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- El alta de un legajo toma FOR SHARE sobre la categoría antes de asignarla.
CREATE TRIGGER proteger_categoria_con_empleados
BEFORE UPDATE OF activa ON public.categorias
FOR EACH ROW WHEN (OLD.activa AND NOT NEW.activa)
EXECUTE FUNCTION private.proteger_categoria_con_empleados();
