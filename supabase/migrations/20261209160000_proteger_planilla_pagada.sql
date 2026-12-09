-- RN-LIQ-25: incluso el dueño de las tablas respeta la inmutabilidad.
CREATE FUNCTION private.proteger_planilla_pagada()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.estado = 'PAGADA' THEN
    RAISE EXCEPTION 'Una planilla pagada es inmutable'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.proteger_planilla_pagada()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TRIGGER proteger_planilla_pagada
BEFORE UPDATE OR DELETE ON public.planillas
FOR EACH ROW EXECUTE FUNCTION private.proteger_planilla_pagada();
