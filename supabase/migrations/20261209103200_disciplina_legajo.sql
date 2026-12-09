CREATE FUNCTION private.disciplina_del_legajo(objetivo bigint, seccion text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM public.empleados e CROSS JOIN private.contexto_usuario() actor
    WHERE e.id = objetivo AND actor.usuario_activo AND actor.perfil_activo
      AND 'disciplina:leer' = ANY(actor.permisos) AND private.puede_leer_empleado(e.id, e.usuario_id)
  ) THEN CASE seccion
    WHEN 'faltas' THEN COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', f.id::text, 'titulo', t.nombre,
        'desde', f.fecha_desde, 'hasta', f.fecha_hasta, 'estado', f.estado_justificacion)
        ORDER BY f.fecha_desde DESC, f.id DESC)
      FROM public.faltas f JOIN public.tipos_falta t ON t.id = f.tipo_falta_id WHERE f.empleado_id = objetivo
    ), '[]'::jsonb)
    WHEN 'sanciones' THEN COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', s.id::text, 'titulo', s.titulo, 'nivel', n.nombre,
        'desde', s.fecha_aplicacion, 'hasta', s.vencimiento_en,
        'estado', CASE WHEN s.estado = 'VIGENTE' AND s.vencimiento_en < fecha.hoy THEN 'VENCIDA' ELSE s.estado::text END)
        ORDER BY s.fecha_aplicacion DESC, s.id DESC)
      FROM public.sanciones s JOIN public.niveles_sancion n ON n.id = s.nivel_sancion_id
      CROSS JOIN (SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
      WHERE s.empleado_id = objetivo
    ), '[]'::jsonb)
  END END
$$;

REVOKE ALL ON FUNCTION private.disciplina_del_legajo(bigint, text) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.disciplina_del_legajo(bigint, text) TO rrhh_app;
