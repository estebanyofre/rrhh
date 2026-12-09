CREATE FUNCTION private.registrar_empleado(
  empresa bigint, unidad bigint, categoria bigint, forma_pago bigint,
  documento text, nombres_legajo text, apellido_legajo text, ingreso date, opcionales jsonb
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  alta record;
  restriccion text;
BEGIN
  SELECT * INTO alta FROM private.registrar_empleado(
    empresa, unidad, categoria, forma_pago, documento, nombres_legajo, apellido_legajo, ingreso
  );
  IF alta.error IS NOT NULL THEN
    RETURN QUERY SELECT NULL::bigint, alta.error;
    RETURN;
  END IF;

  IF opcionales <> '{}'::jsonb THEN
    UPDATE public.empleados e
    SET cuil = opcionales->>'cuil',
        cuit = opcionales->>'cuit',
        fecha_nacimiento = (opcionales->>'fechaNacimiento')::date,
        calle = opcionales->>'calle',
        numero = opcionales->>'numero',
        piso_departamento = opcionales->>'pisoDepartamento',
        localidad = opcionales->>'localidad',
        provincia = opcionales->>'provincia',
        codigo_postal = opcionales->>'codigoPostal',
        telefono = opcionales->>'telefono',
        email = opcionales->>'email',
        banco = opcionales->>'banco',
        cbu = opcionales->>'cbu',
        alias_bancario = opcionales->>'aliasBancario',
        observaciones = opcionales->>'observaciones'
    WHERE e.id = alta.id;
  END IF;
  RETURN QUERY SELECT alta.id, NULL::text;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
    IF restriccion IN ('empleados_cuil_unico', 'empleados_cuit_unico') THEN
      RETURN QUERY SELECT NULL::bigint, 'EMP-CUIT-DUPLICADO'::text;
    ELSE
      RAISE;
    END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date) FROM rrhh_app;
REVOKE ALL ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date, jsonb)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date, jsonb)
  TO rrhh_app;
