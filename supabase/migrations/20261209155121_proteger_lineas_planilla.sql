-- Bloquea la planilla para serializar cambios de estado con escrituras de líneas.
CREATE FUNCTION private.proteger_lineas_planilla()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  planilla_anterior bigint;
  planilla_nueva bigint;
  fila record;
BEGIN
  IF TG_TABLE_NAME = 'lineas_planilla' THEN
    IF TG_OP <> 'INSERT' THEN planilla_anterior := OLD.planilla_id; END IF;
    IF TG_OP <> 'DELETE' THEN planilla_nueva := NEW.planilla_id; END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN
      SELECT l.planilla_id INTO planilla_anterior FROM public.lineas_planilla l WHERE l.id = OLD.linea_planilla_id;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      SELECT l.planilla_id INTO planilla_nueva FROM public.lineas_planilla l WHERE l.id = NEW.linea_planilla_id;
    END IF;
  END IF;

  -- Un orden estable evita inversiones de bloqueo al mover una línea o detalle.
  FOR fila IN
    SELECT p.estado FROM public.planillas p
    WHERE p.id IN (planilla_anterior, planilla_nueva)
    ORDER BY p.id FOR UPDATE
  LOOP
    IF fila.estado <> 'BORRADOR' THEN
      RAISE EXCEPTION 'Solo se modifican líneas de planillas en borrador'
        USING ERRCODE = '23514';
    END IF;
  END LOOP;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.proteger_lineas_planilla()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TRIGGER proteger_lineas_planilla
BEFORE INSERT OR UPDATE OR DELETE ON public.lineas_planilla
FOR EACH ROW EXECUTE FUNCTION private.proteger_lineas_planilla();

CREATE TRIGGER proteger_lineas_conceptos
BEFORE INSERT OR UPDATE OR DELETE ON public.lineas_conceptos
FOR EACH ROW EXECUTE FUNCTION private.proteger_lineas_planilla();
