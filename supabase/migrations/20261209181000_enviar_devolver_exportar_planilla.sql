CREATE FUNCTION private.transicionar_planilla(periodo bigint, accion text, motivo text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  permiso text;
  actual public.planillas%ROWTYPE;
BEGIN
  permiso := CASE accion WHEN 'ENVIAR' THEN 'planilla:enviar' WHEN 'DEVOLVER' THEN 'planilla:devolver' END;
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo
      AND permiso = ANY(a.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  SELECT p.* INTO actual FROM public.planillas p WHERE p.periodo_id = periodo FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIQ-PERIODO-INVALIDO'; END IF;

  IF accion = 'ENVIAR' THEN
    IF actual.estado <> 'BORRADOR' THEN RETURN 'LIQ-TRANSICION-INVALIDA'; END IF;
    IF EXISTS (SELECT 1 FROM public.lineas_planilla WHERE planilla_id = actual.id AND estado = 'BLOQUEADA') THEN
      RETURN 'LIQ-LINEAS-BLOQUEADAS';
    END IF;
    UPDATE public.planillas SET estado = 'ENVIADA_A_FINANZAS',
      enviado_por = nullif(current_setting('app.usuario_id', true), '')::uuid,
      enviado_en = statement_timestamp(), motivo_devolucion = NULL
    WHERE id = actual.id;
  ELSE
    IF actual.estado <> 'ENVIADA_A_FINANZAS' THEN RETURN 'LIQ-TRANSICION-INVALIDA'; END IF;
    IF motivo IS NULL OR motivo !~ '[^[:space:]]' THEN RETURN 'LIQ-MOTIVO-REQUERIDO'; END IF;
    UPDATE public.planillas SET estado = 'BORRADOR',
      motivo_devolucion = regexp_replace(motivo, '^[[:space:]]+|[[:space:]]+$', '', 'g')
    WHERE id = actual.id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.exportar_planilla(periodo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  vista jsonb := private.consultar_planillas(periodo)->0;
  pagos jsonb;
BEGIN
  IF vista IS NULL OR coalesce(vista->>'estado', '') NOT IN ('ENVIADA_A_FINANZAS', 'PAGADA') THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND 'planilla:pagar' = ANY(a.permisos)
  ) THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'lineaId', l.id, 'cbu', l.cbu, 'alias', l.alias_bancario
    )), '[]'::jsonb) INTO pagos
    FROM public.planillas p JOIN public.lineas_planilla l ON l.planilla_id = p.id
    WHERE p.periodo_id = periodo;
  END IF;
  RETURN jsonb_build_object('planilla', vista, 'pagos', pagos);
END;
$$;

REVOKE ALL ON FUNCTION private.transicionar_planilla(bigint, text, text), private.exportar_planilla(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.transicionar_planilla(bigint, text, text), private.exportar_planilla(bigint)
  TO rrhh_app;
