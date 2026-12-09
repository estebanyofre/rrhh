CREATE FUNCTION private.consultar_legajo(objetivo bigint)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, categoria text, fecha_ingreso date, fecha_egreso date
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id, e.legajo, e.nombres, e.apellido, e.dni, u.nombre, c.nombre, e.fecha_ingreso, e.fecha_egreso
  FROM public.empleados e
  CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
  LEFT JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
    AND eu.vigente_desde <= fecha.hoy AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.unidades_negocio u ON u.id = eu.unidad_negocio_id
  LEFT JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
    AND ec.vigente_desde <= fecha.hoy AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.categorias c ON c.id = ec.categoria_id
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
$$;

REVOKE ALL ON FUNCTION private.consultar_legajo(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_legajo(bigint) TO rrhh_app;
