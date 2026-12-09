CREATE FUNCTION private.historia_asignaciones_legajo(objetivo bigint, completa boolean)
RETURNS TABLE (id text, tipo text, nombre text, desde date, hasta date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH autorizado AS MATERIALIZED (
    SELECT e.id, actor.perfil, actor.unidades
    FROM public.empleados e
    CROSS JOIN private.contexto_usuario() AS actor
    WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  ), historia AS (
    SELECT 'unidad-' || eu.id::text AS id, 'UNIDAD'::text AS tipo, unidad.nombre,
      eu.vigente_desde AS desde, eu.vigente_hasta AS hasta
    FROM autorizado a
    JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = a.id
    JOIN public.unidades_negocio unidad ON unidad.id = eu.unidad_negocio_id
    WHERE a.perfil <> 'JEFE_UNIDAD' OR eu.unidad_negocio_id::text = ANY(a.unidades)

    UNION ALL

    SELECT 'categoria-' || ec.id::text, 'CATEGORIA'::text, categoria.nombre,
      ec.vigente_desde, ec.vigente_hasta
    FROM autorizado a
    JOIN public.empleado_categorias ec ON ec.empleado_id = a.id
    JOIN public.categorias categoria ON categoria.id = ec.categoria_id
    WHERE a.perfil <> 'JEFE_UNIDAD' OR EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio eu
      WHERE eu.empleado_id = a.id AND eu.unidad_negocio_id::text = ANY(a.unidades)
        AND eu.vigente_desde <= ec.vigente_desde
        AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= ec.vigente_desde)
    )
  )
  SELECT h.id, h.tipo, h.nombre, h.desde, h.hasta
  FROM historia h
  WHERE completa OR h.desde <= (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  ORDER BY h.desde DESC, h.tipo, h.id
  LIMIT CASE WHEN completa THEN NULL ELSE 10 END
$$;

REVOKE ALL ON FUNCTION private.historia_asignaciones_legajo(bigint, boolean) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.historia_asignaciones_legajo(bigint, boolean) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.historia_reciente_legajo(objetivo bigint)
RETURNS TABLE (id text, tipo text, nombre text, desde date, hasta date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT * FROM private.historia_asignaciones_legajo(objetivo, false)
$$;
