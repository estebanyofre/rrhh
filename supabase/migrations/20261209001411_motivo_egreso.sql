ALTER TABLE "empleados" ADD COLUMN "motivo_egreso" text;

CREATE FUNCTION private.registrar_baja_empleado(objetivo bigint, egreso date, motivo text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  resultado text;
BEGIN
  IF NULLIF(btrim(motivo), '') IS NULL THEN RETURN 'EMP-BAJA-INVALIDA'; END IF;
  resultado := private.registrar_baja_empleado(objetivo, egreso);
  IF resultado IS NOT NULL THEN RETURN resultado; END IF;
  UPDATE public.empleados SET motivo_egreso = btrim(motivo) WHERE id = objetivo;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.registrar_baja_empleado(bigint, date) FROM rrhh_app;
REVOKE ALL ON FUNCTION private.registrar_baja_empleado(bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_baja_empleado(bigint, date, text) TO rrhh_app;
