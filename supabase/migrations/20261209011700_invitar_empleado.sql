CREATE FUNCTION private.registrar_invitacion_empleado(
  nuevo_id uuid, correo text, nombres text, apellido text, perfil text, unidades bigint[], legajo bigint
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  resultado text;
BEGIN
  resultado := private.registrar_invitacion(nuevo_id, correo, nombres, apellido, perfil, unidades);
  IF resultado IS NOT NULL THEN RETURN resultado; END IF;

  UPDATE public.empleados e SET usuario_id = nuevo_id
  WHERE e.id = registrar_invitacion_empleado.legajo AND e.usuario_id IS NULL
    AND private.puede_leer_empleado(e.id, e.usuario_id);
  IF NOT FOUND THEN
    -- El bloque de excepción revierte también el alta del usuario.
    IF EXISTS (
      SELECT 1 FROM public.empleados e WHERE e.id = registrar_invitacion_empleado.legajo AND e.usuario_id IS NOT NULL
        AND private.puede_leer_empleado(e.id, e.usuario_id)
    ) THEN RAISE SQLSTATE 'P1501'; END IF;
    RAISE SQLSTATE 'P1502';
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN SQLSTATE 'P1501' THEN RETURN 'USR-LEGAJO-YA-VINCULADO';
  WHEN SQLSTATE 'P1502' THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;

REVOKE ALL ON FUNCTION private.registrar_invitacion_empleado(uuid, text, text, text, text, bigint[], bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_invitacion_empleado(uuid, text, text, text, text, bigint[], bigint) TO rrhh_app;
