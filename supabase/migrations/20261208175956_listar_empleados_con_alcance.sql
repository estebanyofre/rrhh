CREATE FUNCTION private.puede_leer_empleado(objetivo bigint, usuario_vinculado uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) AS fecha
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:leer' = ANY(actor.permisos)
      AND CASE actor.perfil
        WHEN 'EMPLEADO' THEN usuario_vinculado = actor.id
        WHEN 'JEFE_UNIDAD' THEN EXISTS (
          SELECT 1 FROM public.empleado_unidad_negocio AS u
          WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
            AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
        )
        ELSE actor.perfil IN ('ADMIN', 'RRHH', 'FINANZAS')
      END
  )
$$;

CREATE FUNCTION private.listar_empleados(busqueda text)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, fecha_ingreso date, fecha_egreso date
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id, e.legajo, e.nombres, e.apellido, e.dni, unidad.nombre, e.fecha_ingreso, e.fecha_egreso
  FROM public.empleados AS e
  CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) AS fecha
  LEFT JOIN public.empleado_unidad_negocio AS asignacion ON asignacion.empleado_id = e.id
    AND asignacion.vigente_desde <= fecha.hoy
    AND (asignacion.vigente_hasta IS NULL OR asignacion.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.unidades_negocio AS unidad ON unidad.id = asignacion.unidad_negocio_id
  WHERE private.puede_leer_empleado(e.id, e.usuario_id)
    AND (busqueda = '' OR e.dni = busqueda OR e.legajo = busqueda
      OR strpos(lower(e.nombres || ' ' || e.apellido), lower(busqueda)) > 0
      OR strpos(lower(e.apellido || ' ' || e.nombres), lower(busqueda)) > 0)
  ORDER BY e.apellido, e.nombres, e.id
$$;

REVOKE ALL ON FUNCTION private.puede_leer_empleado(bigint, uuid), private.listar_empleados(text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.puede_leer_empleado(bigint, uuid), private.listar_empleados(text) TO rrhh_app;

GRANT SELECT (id, legajo, nombres, apellido, dni, fecha_ingreso, fecha_egreso) ON public.empleados TO rrhh_app;
CREATE POLICY empleados_listado ON public.empleados FOR SELECT TO rrhh_app
  USING (private.puede_leer_empleado(id, usuario_id));
