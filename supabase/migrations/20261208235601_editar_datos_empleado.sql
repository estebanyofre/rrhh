CREATE FUNCTION private.editar_datos_empleado(objetivo bigint, cambios jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actual public.empleados%ROWTYPE;
  nuevo public.empleados%ROWTYPE;
  restriccion text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT e.* INTO actual FROM public.empleados e
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  nuevo := jsonb_populate_record(actual, cambios);
  UPDATE public.empleados e SET
    nombres = nuevo.nombres, apellido = nuevo.apellido, dni = nuevo.dni,
    cuil = nuevo.cuil, cuit = nuevo.cuit, fecha_nacimiento = nuevo.fecha_nacimiento,
    calle = nuevo.calle, numero = nuevo.numero, piso_departamento = nuevo.piso_departamento,
    localidad = nuevo.localidad, provincia = nuevo.provincia, codigo_postal = nuevo.codigo_postal,
    telefono = nuevo.telefono, email = nuevo.email, banco = nuevo.banco, cbu = nuevo.cbu,
    alias_bancario = nuevo.alias_bancario, observaciones = nuevo.observaciones
  WHERE e.id = objetivo;
  RETURN NULL;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
    IF restriccion = 'empleados_dni_unico' THEN RETURN 'EMP-DNI-DUPLICADO'; END IF;
    IF restriccion IN ('empleados_cuil_unico', 'empleados_cuit_unico') THEN RETURN 'EMP-CUIT-DUPLICADO'; END IF;
    RAISE;
END;
$$;

REVOKE ALL ON FUNCTION private.editar_datos_empleado(bigint, jsonb) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.editar_datos_empleado(bigint, jsonb) TO rrhh_app;

CREATE FUNCTION private.datos_editables_empleado(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'nombres', e.nombres, 'apellido', e.apellido, 'dni', e.dni,
    'cuil', e.cuil, 'cuit', e.cuit, 'fechaNacimiento', e.fecha_nacimiento,
    'calle', e.calle, 'numero', e.numero, 'pisoDepartamento', e.piso_departamento,
    'localidad', e.localidad, 'provincia', e.provincia, 'codigoPostal', e.codigo_postal,
    'telefono', e.telefono, 'email', e.email, 'banco', e.banco, 'cbu', e.cbu,
    'aliasBancario', e.alias_bancario, 'observaciones', e.observaciones
  )
  FROM public.empleados e
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() actor
      WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
    )
$$;

REVOKE ALL ON FUNCTION private.datos_editables_empleado(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.datos_editables_empleado(bigint) TO rrhh_app;
