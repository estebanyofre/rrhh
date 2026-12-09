CREATE FUNCTION private.proteger_historial_categoria()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.vigente_hasta IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Cerrar el precio solo fija su fecha final, sin cambiar los datos históricos.
  IF NEW.vigente_hasta IS NOT NULL
    AND (pg_catalog.to_jsonb(NEW) - 'vigente_hasta') IS DISTINCT FROM
        (pg_catalog.to_jsonb(OLD) - 'vigente_hasta') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.proteger_historial_categoria() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TRIGGER proteger_historial
BEFORE UPDATE OR DELETE ON public.categoria_precios
FOR EACH ROW EXECUTE FUNCTION private.proteger_historial_categoria();
