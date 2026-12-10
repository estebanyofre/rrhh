-- M1.1 · Buscador de empleados reutilizable: búsqueda parcial por nombre,
-- apellido o número de legajo, insensible a mayúsculas y tildes, con el
-- permiso, el alcance y la elegibilidad de cada formulario que selecciona un
-- empleado (faltas, sanciones, solicitudes de vacaciones e invitación).
-- La función de normalización se declara IMMUTABLE para reutilizarla en
-- índices si el volumen lo pide: eso presupone que las reglas de `unaccent`
-- no cambian; si cambiaran, habría que reconstruir los índices dependientes.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;

CREATE FUNCTION private.normalizar_texto(texto text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT lower(public.unaccent('public.unaccent'::regdictionary, texto))
$$;

CREATE FUNCTION private.buscar_empleados_para_seleccion(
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
      -- Mismos criterios que `opciones_registrar_falta` y `consultar_sanciones`.
      WHEN 'faltas' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'sanciones' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      -- Mismo criterio que `vacaciones_para_solicitar`: el empleado solo se encuentra a sí mismo.
      WHEN 'vacaciones' THEN a.perfil IN ('ADMIN', 'RRHH')
        OR (a.perfil = 'JEFE_UNIDAD' AND e.id IN (SELECT id FROM en_mis_unidades))
        OR (a.perfil = 'EMPLEADO' AND e.usuario_id = a.id)
      -- Mismo criterio que `listar_legajos_para_invitar`: solo legajos vinculables.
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

REVOKE ALL ON FUNCTION private.normalizar_texto(text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.buscar_empleados_para_seleccion(text, text, integer, integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.normalizar_texto(text),
  private.buscar_empleados_para_seleccion(text, text, integer, integer) TO rrhh_app;
