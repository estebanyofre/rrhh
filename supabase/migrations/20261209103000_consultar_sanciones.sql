CREATE FUNCTION private.consultar_sanciones()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH actor AS MATERIALIZED (
    SELECT c.*, (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy
    FROM private.contexto_usuario() c
    WHERE c.usuario_activo AND c.perfil_activo AND 'disciplina:leer' = ANY(c.permisos)
  ), disponibles AS MATERIALIZED (
    SELECT e.id, concat_ws(' ', e.legajo, '·', e.apellido, e.nombres) AS nombre, f.empresa_id
    FROM public.empleados e JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
    CROSS JOIN actor a
    WHERE 'sanciones:registrar' = ANY(a.permisos) AND e.fecha_ingreso <= a.hoy
      AND (a.perfil <> 'JEFE_UNIDAD' OR EXISTS (
        SELECT 1 FROM public.empleado_unidad_negocio u WHERE u.empleado_id = e.id
          AND u.unidad_negocio_id::text = ANY(a.unidades)
          AND u.vigente_desde <= a.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= a.hoy)
      ))
  )
  SELECT jsonb_build_object(
    'empleados', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'nombre', nombre) ORDER BY nombre, id)
      FROM disponibles), '[]'),
    'niveles', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', n.id::text, 'nombre', n.nombre) ORDER BY n.peso_riesgo, n.id)
      FROM public.niveles_sancion n WHERE n.activo AND EXISTS (SELECT 1 FROM disponibles d WHERE d.empresa_id = n.empresa_id)), '[]'),
    'sanciones', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', s.id::text, 'empleado', concat_ws(' ', e.apellido, e.nombres),
        'titulo', s.titulo, 'nivel', n.nombre, 'aplicacion', s.fecha_aplicacion, 'vencimiento', s.vencimiento_en,
        'estado', CASE WHEN s.estado = 'VIGENTE' AND s.vencimiento_en < a.hoy THEN 'VENCIDA' ELSE s.estado::text END)
        ORDER BY s.fecha_aplicacion DESC, s.id DESC)
      FROM public.sanciones s JOIN public.empleados e ON e.id = s.empleado_id
      JOIN public.niveles_sancion n ON n.id = s.nivel_sancion_id CROSS JOIN actor a
      WHERE private.puede_leer_empleado(e.id, e.usuario_id)
    ), '[]')
  )
$$;

REVOKE ALL ON FUNCTION private.consultar_sanciones() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_sanciones() TO rrhh_app;
