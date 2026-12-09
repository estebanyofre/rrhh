CREATE FUNCTION private.opciones_registrar_falta()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH disponibles AS MATERIALIZED (
    SELECT e.id, e.legajo, e.apellido, e.nombres, f.empresa_id
    FROM public.empleados e JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
    CROSS JOIN private.contexto_usuario() actor
    CROSS JOIN (SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'faltas:registrar' = ANY(actor.permisos)
      AND e.fecha_ingreso <= fecha.hoy
      AND (actor.perfil <> 'JEFE_UNIDAD' OR EXISTS (
        SELECT 1 FROM public.empleado_unidad_negocio u WHERE u.empleado_id = e.id
          AND u.unidad_negocio_id::text = ANY(actor.unidades)
          AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
      ))
  )
  SELECT jsonb_build_object(
    'empleados', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text,
      'nombre', concat_ws(' ', legajo, '·', apellido, nombres)) ORDER BY apellido, nombres, id) FROM disponibles), '[]'),
    'tipos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', t.id::text, 'nombre', t.nombre) ORDER BY t.nombre, t.id)
      FROM public.tipos_falta t WHERE t.activo AND EXISTS (SELECT 1 FROM disponibles d WHERE d.empresa_id = t.empresa_id)), '[]')
  )
$$;

REVOKE ALL ON FUNCTION private.opciones_registrar_falta() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.opciones_registrar_falta() TO rrhh_app;
