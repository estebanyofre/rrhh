CREATE FUNCTION private.registrar_baja_empleado(objetivo bigint, egreso date)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ingreso date;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  -- Comparte el bloqueo con los cambios de unidad y categoría.
  SELECT e.fecha_ingreso INTO ingreso
  FROM public.empleados e
  WHERE e.id = objetivo AND e.fecha_egreso IS NULL
    AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE;
  IF NOT FOUND OR egreso IS NULL OR egreso <= ingreso THEN RETURN 'EMP-BAJA-INVALIDA'; END IF;

  -- Una baja no borra asignaciones ni deja vigencias posteriores al egreso.
  IF EXISTS (SELECT 1 FROM public.empleado_unidad_negocio WHERE empleado_id = objetivo AND vigente_desde > egreso)
     OR EXISTS (SELECT 1 FROM public.empleado_categorias WHERE empleado_id = objetivo AND vigente_desde > egreso) THEN
    RETURN 'EMP-BAJA-INVALIDA';
  END IF;

  UPDATE public.empleado_unidad_negocio SET vigente_hasta = egreso
  WHERE empleado_id = objetivo AND vigente_desde <= egreso
    AND (vigente_hasta IS NULL OR vigente_hasta > egreso);

  UPDATE public.empleado_categorias SET vigente_hasta = egreso
  WHERE empleado_id = objetivo AND vigente_desde <= egreso
    AND (vigente_hasta IS NULL OR vigente_hasta > egreso);

  UPDATE public.empleados SET fecha_egreso = egreso WHERE id = objetivo;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.registrar_baja_empleado(bigint, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_baja_empleado(bigint, date) TO rrhh_app;
