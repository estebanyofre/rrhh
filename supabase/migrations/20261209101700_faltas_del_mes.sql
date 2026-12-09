CREATE FUNCTION private.faltas_del_mes(inicio date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', f.id::text, 'nombre', concat_ws(' ', e.apellido, e.nombres),
    'tipo', t.nombre, 'desde', f.fecha_desde, 'hasta', f.fecha_hasta, 'estado', f.estado_justificacion
  ) ORDER BY f.fecha_desde, e.apellido, e.nombres, f.id), '[]'::jsonb)
  FROM public.faltas f
  JOIN public.empleados e ON e.id = f.empleado_id
  JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
  WHERE f.fecha_hasta >= inicio AND f.fecha_desde < inicio + interval '1 month'
    AND private.puede_leer_empleado(e.id, e.usuario_id)
    AND EXISTS (SELECT 1 FROM private.contexto_usuario() actor
      WHERE actor.usuario_activo AND actor.perfil_activo AND 'disciplina:leer' = ANY(actor.permisos))
$$;

REVOKE ALL ON FUNCTION private.faltas_del_mes(date) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.faltas_del_mes(date) TO rrhh_app;
