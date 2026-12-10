-- T7.2: el flujo manual crea el usuario confirmado sin invited_at; se acepta cualquiera de las dos marcas.
CREATE OR REPLACE FUNCTION private.registrar_invitacion(
  nuevo_id uuid, correo text, nombres text, apellido text, perfil text, unidades bigint[]
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  operador record;
  destino bigint;
BEGIN
  SELECT * INTO operador FROM private.contexto_usuario();
  IF NOT FOUND OR NOT operador.usuario_activo OR NOT operador.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(operador.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF operador.perfil <> 'ADMIN' AND
     (operador.perfil <> 'RRHH' OR perfil NOT IN ('EMPLEADO', 'JEFE_UNIDAD')) THEN
    RETURN 'AUT-PERMISO-INSUFICIENTE';
  END IF;

  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = perfil AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF perfil = 'JEFE_UNIDAD' AND coalesce(cardinality(unidades), 0) = 0 THEN
    RETURN 'USR-JEFE-SIN-UNIDAD';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users a
    WHERE a.id = nuevo_id AND a.email = correo
      AND (a.invited_at IS NOT NULL OR a.email_confirmed_at IS NOT NULL)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  INSERT INTO public.usuarios (id, email, nombres, apellido, perfil_id)
  VALUES (nuevo_id, correo, nombres, apellido, destino);
  IF perfil = 'JEFE_UNIDAD' THEN
    INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
    SELECT nuevo_id, unidad FROM unnest(unidades) AS u(unidad);
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN unique_violation THEN RETURN 'USR-EMAIL-DUPLICADO';
  WHEN foreign_key_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;

REVOKE ALL ON FUNCTION private.registrar_invitacion(uuid, text, text, text, text, bigint[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_invitacion(uuid, text, text, text, text, bigint[]) TO rrhh_app;
