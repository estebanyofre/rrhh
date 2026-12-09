CREATE FUNCTION private.anular_sancion(objetivo bigint, motivo text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  motivo_limpio text := NULLIF(btrim(motivo), '');
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo OR actor.perfil <> 'RRHH'
    OR NOT ('sanciones:anular' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF motivo_limpio IS NULL THEN RETURN 'SAN-MOTIVO-REQUERIDO'; END IF;

  UPDATE public.sanciones SET estado = 'ANULADA', motivo_anulacion = motivo_limpio, anulada_por = actor.id
  WHERE id = objetivo AND estado = 'VIGENTE';
  IF NOT FOUND THEN RETURN 'SAN-TRANSICION-INVALIDA'; END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.proteger_anulacion_sancion()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF OLD.estado = 'ANULADA' AND (NEW.estado, NEW.motivo_anulacion, NEW.anulada_por)
    IS DISTINCT FROM (OLD.estado, OLD.motivo_anulacion, OLD.anulada_por) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'sanciones_anulacion_irreversible',
      MESSAGE = 'SAN-TRANSICION-INVALIDA';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sanciones_anulacion_irreversible BEFORE UPDATE OF estado, motivo_anulacion, anulada_por
ON public.sanciones FOR EACH ROW EXECUTE FUNCTION private.proteger_anulacion_sancion();

REVOKE ALL ON FUNCTION private.anular_sancion(bigint, text), private.proteger_anulacion_sancion()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.anular_sancion(bigint, text) TO rrhh_app;
