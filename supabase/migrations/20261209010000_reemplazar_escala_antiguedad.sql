CREATE FUNCTION private.reemplazar_escala_antiguedad(empresa bigint, escala jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  -- La fila de empresa existe incluso cuando aún no hay una escala.
  PERFORM 1 FROM public.empresas WHERE id = empresa FOR UPDATE;
  IF NOT FOUND THEN RETURN 'VAC-ESCALA-INVALIDA'; END IF;

  DELETE FROM public.escalas_antiguedad WHERE empresa_id = empresa;
  INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
  SELECT empresa, t.anios_desde, t.anios_hasta, t.dias
  FROM jsonb_to_recordset(escala) AS t(anios_desde smallint, anios_hasta smallint, dias smallint);

  IF NOT EXISTS (
    SELECT 1 FROM public.escalas_antiguedad WHERE empresa_id = empresa AND anios_hasta IS NULL
  ) OR EXISTS (
    SELECT 1 FROM (
      SELECT anios_desde, lag(anios_hasta::integer + 1, 1, 0) OVER (ORDER BY anios_desde) AS esperado
      FROM public.escalas_antiguedad WHERE empresa_id = empresa
    ) tramos WHERE anios_desde IS DISTINCT FROM esperado
  ) THEN
    RAISE check_violation USING MESSAGE = 'VAC-ESCALA-INVALIDA';
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN exclusion_violation THEN RETURN 'VAC-ESCALA-SOLAPADA';
  WHEN check_violation OR not_null_violation OR data_exception THEN RETURN 'VAC-ESCALA-INVALIDA';
END;
$$;

REVOKE ALL ON FUNCTION private.reemplazar_escala_antiguedad(bigint, jsonb)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.reemplazar_escala_antiguedad(bigint, jsonb) TO rrhh_app;
