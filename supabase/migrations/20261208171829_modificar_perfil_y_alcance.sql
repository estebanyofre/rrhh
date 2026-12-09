CREATE FUNCTION private.alcance_para_editar(objetivo uuid)
RETURNS bigint[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT ARRAY(
    SELECT u.unidad_negocio_id
    FROM public.usuario_unidad_negocio AS u WHERE u.usuario_id = objetivo
  )
  FROM private.contexto_usuario() AS actor
  WHERE actor.usuario_activo AND actor.perfil_activo AND actor.perfil = 'ADMIN'
    AND 'usuarios:administrar' = ANY(actor.permisos)
$$;

CREATE FUNCTION private.modificar_perfil_y_alcance(objetivo uuid, nuevo_perfil text, unidades bigint[])
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  destino bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil <> 'ADMIN' THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF nuevo_perfil = 'JEFE_UNIDAD' AND coalesce(cardinality(unidades), 0) = 0 THEN
    RETURN 'USR-JEFE-SIN-UNIDAD';
  END IF;
  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = nuevo_perfil AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;

  -- La escritura toma el bloqueo de fila del usuario antes de reemplazar su alcance.
  UPDATE public.usuarios SET perfil_id = destino, actualizado_en = statement_timestamp()
    WHERE id = objetivo;
  IF NOT FOUND THEN RETURN 'USR-NO-ENCONTRADO'; END IF;
  DELETE FROM public.usuario_unidad_negocio WHERE usuario_id = objetivo;
  IF nuevo_perfil = 'JEFE_UNIDAD' THEN
    INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
    SELECT DISTINCT objetivo, unidad FROM unnest(unidades) AS u(unidad);
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN foreign_key_violation OR not_null_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;

REVOKE ALL ON FUNCTION private.alcance_para_editar(uuid),
  private.modificar_perfil_y_alcance(uuid, text, bigint[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.alcance_para_editar(uuid),
  private.modificar_perfil_y_alcance(uuid, text, bigint[]) TO rrhh_app;
