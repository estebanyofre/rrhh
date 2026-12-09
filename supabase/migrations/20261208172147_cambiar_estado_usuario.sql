CREATE FUNCTION private.cambiar_estado_usuario(objetivo uuid, nuevo_estado boolean)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil <> 'ADMIN' THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;

  UPDATE public.usuarios
    SET activo = nuevo_estado, actualizado_en = statement_timestamp()
    WHERE id = objetivo AND activo IS DISTINCT FROM nuevo_estado;
  IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM public.usuarios WHERE id = objetivo) THEN
    RETURN 'USR-NO-ENCONTRADO';
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.cambiar_estado_usuario(uuid, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cambiar_estado_usuario(uuid, boolean) TO rrhh_app;
