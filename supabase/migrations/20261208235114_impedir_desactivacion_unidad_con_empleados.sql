CREATE FUNCTION private.proteger_unidad_con_empleados()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u
    WHERE u.unidad_negocio_id = OLD.id
      AND u.vigente_desde <= hoy
      AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      CONSTRAINT = 'unidades_negocio_sin_empleados_vigentes',
      MESSAGE = 'ORG-UNIDAD-CON-EMPLEADOS';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.proteger_unidad_con_empleados()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- El UPDATE y el FOR SHARE del alta de legajos se serializan sobre la misma unidad.
CREATE TRIGGER proteger_unidad_con_empleados
BEFORE UPDATE OF activa ON public.unidades_negocio
FOR EACH ROW WHEN (OLD.activa AND NOT NEW.activa)
EXECUTE FUNCTION private.proteger_unidad_con_empleados();
