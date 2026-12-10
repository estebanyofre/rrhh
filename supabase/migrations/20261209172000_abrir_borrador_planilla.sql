-- UC-30: la primera operación de la transacción autoriza y bloquea el borrador.
CREATE FUNCTION private.abrir_borrador_planilla(periodo bigint)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  planilla bigint;
  estado_actual public.estado_planilla;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'planilla:generar' = ANY(actor.permisos)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUT-SIN-PERMISO';
  END IF;

  PERFORM p.id FROM public.periodos_liquidacion p WHERE p.id = periodo FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'LIQ-PERIODO-INVALIDO';
  END IF;

  INSERT INTO public.planillas (periodo_id) VALUES (periodo)
  ON CONFLICT (periodo_id) DO NOTHING;

  SELECT p.id, p.estado INTO STRICT planilla, estado_actual
  FROM public.planillas p WHERE p.periodo_id = periodo
  FOR UPDATE;

  IF estado_actual <> 'BORRADOR' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'LIQ-PERIODO-DUPLICADO';
  END IF;
  RETURN planilla;
END;
$$;

REVOKE ALL ON FUNCTION private.abrir_borrador_planilla(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.abrir_borrador_planilla(bigint) TO rrhh_app;
