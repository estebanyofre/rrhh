CREATE OR REPLACE FUNCTION private.puede_leer_empleado(objetivo bigint, usuario_vinculado uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:leer' = ANY(actor.permisos)
      AND CASE actor.perfil
        WHEN 'EMPLEADO' THEN usuario_vinculado = actor.id
        WHEN 'JEFE_UNIDAD' THEN usuario_vinculado = actor.id OR EXISTS (
          SELECT 1 FROM public.empleado_unidad_negocio u
          WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
            AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
        )
        ELSE actor.perfil IN ('ADMIN', 'RRHH', 'FINANZAS')
      END
  )
$$;

CREATE OR REPLACE FUNCTION private.historia_asignaciones_legajo(objetivo bigint, completa boolean)
RETURNS TABLE (id text, tipo text, nombre text, desde date, hasta date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH autorizado AS MATERIALIZED (
    SELECT e.id, actor.unidades, actor.perfil = 'JEFE_UNIDAD' AND e.usuario_id IS DISTINCT FROM actor.id AS limitar
    FROM public.empleados e CROSS JOIN private.contexto_usuario() actor
    WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  ), historia AS (
    SELECT 'unidad-' || eu.id::text AS id, 'UNIDAD'::text AS tipo, unidad.nombre,
      eu.vigente_desde AS desde, eu.vigente_hasta AS hasta
    FROM autorizado a
    JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = a.id
    JOIN public.unidades_negocio unidad ON unidad.id = eu.unidad_negocio_id
    WHERE NOT a.limitar OR eu.unidad_negocio_id::text = ANY(a.unidades)
    UNION ALL
    SELECT 'categoria-' || ec.id::text, 'CATEGORIA'::text, categoria.nombre, ec.vigente_desde, ec.vigente_hasta
    FROM autorizado a
    JOIN public.empleado_categorias ec ON ec.empleado_id = a.id
    JOIN public.categorias categoria ON categoria.id = ec.categoria_id
    WHERE NOT a.limitar OR EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio eu
      WHERE eu.empleado_id = a.id AND eu.unidad_negocio_id::text = ANY(a.unidades)
        AND eu.vigente_desde <= ec.vigente_desde
        AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= ec.vigente_desde)
    )
  )
  SELECT h.id, h.tipo, h.nombre, h.desde, h.hasta FROM historia h
  WHERE completa OR h.desde <= (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  ORDER BY h.desde DESC, h.tipo, h.id
  LIMIT CASE WHEN completa THEN NULL ELSE 10 END
$$;
