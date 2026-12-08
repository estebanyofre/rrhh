-- Auditoría de solo agregado (RN-AUD-01). La aplicación no escribe la tabla:
-- la inserta esta función, que corre con los privilegios del dueño.
ALTER TABLE public.auditoria_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auditoria_eventos FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON SEQUENCE public.auditoria_eventos_id_seq FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE FUNCTION private.fn_auditar()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  usuario uuid;
  entidad_id bigint;
BEGIN
  BEGIN
    usuario := NULLIF(pg_catalog.current_setting('app.usuario_id', true), '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    usuario := NULL;
  END;

  IF TG_OP = 'DELETE' THEN
    entidad_id := (to_jsonb(OLD) ->> 'id')::bigint;
  ELSE
    entidad_id := (to_jsonb(NEW) ->> 'id')::bigint;
  END IF;

  INSERT INTO public.auditoria_eventos (
    usuario_id, accion, entidad, entidad_id, datos_anteriores, datos_nuevos
  ) VALUES (
    usuario,
    TG_TABLE_NAME || '.' || lower(TG_OP),
    TG_TABLE_NAME,
    entidad_id,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE '{}'::jsonb END
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.fn_auditar() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
