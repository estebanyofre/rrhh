-- RN-CAT-07: devolver el mismo error de dominio al corregir o borrar un precio usado.
CREATE OR REPLACE FUNCTION private.proteger_historial_categoria()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.lineas_planilla AS lp WHERE lp.categoria_precio_id = OLD.id
    ) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-EN-USO';
    END IF;
    IF OLD.vigente_hasta IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.vigente_hasta IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
  END IF;

  -- Cerrar el precio (UC-11) solo fija su fecha final.
  IF NEW.vigente_hasta IS NOT NULL THEN
    IF (pg_catalog.to_jsonb(NEW) - 'vigente_hasta') IS DISTINCT FROM
        (pg_catalog.to_jsonb(OLD) - 'vigente_hasta') THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CAT-PRECIO-CERRADO';
    END IF;
    RETURN NEW;
  END IF;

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
