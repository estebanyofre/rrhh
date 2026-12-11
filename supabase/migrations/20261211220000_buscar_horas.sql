-- M2.3: propósito "horas" para el buscador M1.1 (UC-29), mismos criterios de
-- alcance que "faltas" pero con el permiso horas:cargar.
CREATE OR REPLACE FUNCTION private.buscar_empleados_para_seleccion(
  busqueda text, proposito text, pagina integer, por_pagina integer
)
RETURNS TABLE (id bigint, legajo text, apellido text, nombres text, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH actor AS MATERIALIZED (
    SELECT c.*, (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy
    FROM private.contexto_usuario() c
    WHERE c.usuario_activo AND c.perfil_activo AND CASE proposito
      WHEN 'faltas' THEN 'faltas:registrar' = ANY(c.permisos)
      WHEN 'sanciones' THEN 'sanciones:registrar' = ANY(c.permisos)
      WHEN 'horas' THEN 'horas:cargar' = ANY(c.permisos)
      WHEN 'vacaciones' THEN 'vacaciones:solicitar' = ANY(c.permisos) OR 'vacaciones:aprobar' = ANY(c.permisos)
      WHEN 'invitacion' THEN 'usuarios:administrar' = ANY(c.permisos) AND c.perfil IN ('ADMIN', 'RRHH')
      ELSE false
    END
  ), en_mis_unidades AS (
    SELECT e.id
    FROM public.empleados e
    CROSS JOIN actor a
    WHERE e.fecha_ingreso <= a.hoy
      AND EXISTS (
        SELECT 1 FROM public.empleado_unidad_negocio u
        WHERE u.empleado_id = e.id AND u.unidad_negocio_id::text = ANY(a.unidades)
          AND u.vigente_desde <= a.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= a.hoy)
      )
  ), elegibles AS (
    SELECT e.id, e.legajo, e.apellido, e.nombres
    FROM public.empleados e
    CROSS JOIN actor a
    WHERE CASE proposito
      WHEN 'faltas' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'sanciones' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'horas' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'vacaciones' THEN a.perfil IN ('ADMIN', 'RRHH')
        OR (a.perfil = 'JEFE_UNIDAD' AND e.id IN (SELECT id FROM en_mis_unidades))
        OR (a.perfil = 'EMPLEADO' AND e.usuario_id = a.id)
      WHEN 'invitacion' THEN e.usuario_id IS NULL AND private.puede_leer_empleado(e.id, e.usuario_id)
      ELSE false
    END
      AND (busqueda IS NULL OR busqueda = ''
        OR strpos(private.normalizar_texto(e.nombres || ' ' || e.apellido), private.normalizar_texto(busqueda)) > 0
        OR strpos(private.normalizar_texto(e.apellido || ' ' || e.nombres), private.normalizar_texto(busqueda)) > 0
        OR strpos(lower(e.legajo), lower(busqueda)) > 0)
  )
  SELECT e.id, e.legajo, e.apellido, e.nombres, count(*) OVER () AS total
  FROM elegibles e
  ORDER BY e.apellido, e.nombres, e.id
  LIMIT COALESCE(NULLIF(por_pagina, 0), 10)
  OFFSET GREATEST(COALESCE(pagina, 1) - 1, 0) * COALESCE(NULLIF(por_pagina, 0), 10)
$$;
