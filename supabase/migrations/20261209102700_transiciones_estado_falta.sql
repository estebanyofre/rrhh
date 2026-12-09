CREATE FUNCTION private.validar_transicion_estado_falta()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.estado_justificacion IN ('SIN_JUSTIFICAR', 'PENDIENTE_REVISION') THEN
      RETURN NEW;
    END IF;
  ELSIF NEW.estado_justificacion = OLD.estado_justificacion
    OR (OLD.estado_justificacion IN ('SIN_JUSTIFICAR', 'RECHAZADA')
      AND NEW.estado_justificacion = 'PENDIENTE_REVISION')
    OR (OLD.estado_justificacion = 'PENDIENTE_REVISION'
      AND NEW.estado_justificacion IN ('JUSTIFICADA', 'RECHAZADA'))
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION USING ERRCODE = '23514',
    CONSTRAINT = 'faltas_transicion_estado_valida', MESSAGE = 'FAL-TRANSICION-INVALIDA';
END;
$$;

CREATE TRIGGER faltas_transicion_estado_valida
BEFORE INSERT OR UPDATE OF estado_justificacion ON public.faltas
FOR EACH ROW EXECUTE FUNCTION private.validar_transicion_estado_falta();

REVOKE ALL ON FUNCTION private.validar_transicion_estado_falta()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
