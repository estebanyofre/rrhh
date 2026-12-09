CREATE FUNCTION private.filtrar_empleados(busqueda text, filtro_unidad bigint, filtro_categoria bigint, filtro_estado text)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, categoria text, fecha_ingreso date, fecha_egreso date, unidad_id bigint, categoria_id bigint
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id, e.legajo, e.nombres, e.apellido, e.dni, u.nombre, c.nombre,
    e.fecha_ingreso, e.fecha_egreso, u.id, c.id
  FROM public.empleados e
  CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
  LEFT JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
    AND eu.vigente_desde <= fecha.hoy AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.unidades_negocio u ON u.id = eu.unidad_negocio_id
  LEFT JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
    AND ec.vigente_desde <= fecha.hoy AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.categorias c ON c.id = ec.categoria_id
  WHERE private.puede_leer_empleado(e.id, e.usuario_id)
    AND (filtro_unidad IS NULL OR u.id = filtro_unidad)
    AND (filtro_categoria IS NULL OR c.id = filtro_categoria)
    AND (filtro_estado IS NULL OR filtro_estado = CASE WHEN e.fecha_egreso IS NULL THEN 'activo' ELSE 'baja' END)
    AND (busqueda = '' OR e.dni = busqueda OR e.legajo = busqueda
      OR strpos(lower(e.nombres || ' ' || e.apellido), lower(busqueda)) > 0
      OR strpos(lower(e.apellido || ' ' || e.nombres), lower(busqueda)) > 0)
  ORDER BY e.apellido, e.nombres, e.id
$$;

REVOKE ALL ON FUNCTION private.filtrar_empleados(text, bigint, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.filtrar_empleados(text, bigint, bigint, text) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.listar_empleados(busqueda text)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, fecha_ingreso date, fecha_egreso date
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT f.id, f.legajo, f.nombres, f.apellido, f.dni, f.unidad, f.fecha_ingreso, f.fecha_egreso
  FROM private.filtrar_empleados(busqueda, NULL, NULL, NULL) AS f
$$;
