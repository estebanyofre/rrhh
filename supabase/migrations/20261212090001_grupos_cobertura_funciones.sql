-- M3.1 · Cobertura de vacaciones: grupos (UC-44), advertencia en UC-24/25
-- (RN-VAC-13 a RN-VAC-16) y RLS. La advertencia nunca bloquea (ADR 0012).

-- UC-44 · RN-VAC-13: guarda un grupo (alta o edición) con sus integrantes.
-- Devuelve NULL si guardó, o un código de error estable (estilo del repo).
CREATE FUNCTION private.guardar_grupo_vacacional(
  p_empresa bigint, p_grupo_id bigint, p_nombre text, p_minimo smallint, p_activo boolean, p_integrantes bigint[]
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  nuevo_id bigint;
  integrante bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  IF btrim(p_nombre) = '' THEN RETURN 'VAC-GRUPO-NOMBRE-REQUERIDO'; END IF;
  IF p_minimo < 1 OR p_minimo > 99 THEN RETURN 'VAC-GRUPO-MINIMO-INVALIDO'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = p_empresa) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  IF p_grupo_id IS NULL THEN
    BEGIN
      INSERT INTO public.grupos_vacacionales (empresa_id, nombre, minimo_personas, activo)
        VALUES (p_empresa, btrim(p_nombre), p_minimo, p_activo) RETURNING id INTO nuevo_id;
    EXCEPTION WHEN unique_violation THEN
      RETURN 'VAC-GRUPO-NOMBRE-DUPLICADO';
    END;
  ELSE
    UPDATE public.grupos_vacacionales
      SET nombre = btrim(p_nombre), minimo_personas = p_minimo, activo = p_activo
      WHERE id = p_grupo_id AND empresa_id = p_empresa
      RETURNING id INTO nuevo_id;
    IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
    DELETE FROM public.miembros_grupo_vacacionales WHERE grupo_id = nuevo_id;
  END IF;

  FOREACH integrante IN ARRAY p_integrantes LOOP
    INSERT INTO public.miembros_grupo_vacacionales (grupo_id, empleado_id)
      VALUES (nuevo_id, integrante)
      ON CONFLICT DO NOTHING;
  END LOOP;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

-- UC-44: los grupos de la empresa con sus integrantes (legajo y nombre para la
-- pantalla de configuración, alcance de vacaciones:administrar).
CREATE FUNCTION private.grupos_vacacionales_config(empresa bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'grupoId', g.id, 'nombre', g.nombre, 'minimo', g.minimo_personas, 'activo', g.activo,
    'integrantes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'empleadoId', m.empleado_id, 'legajo', e.legajo,
        'nombreCompleto', e.nombres || ' ' || e.apellido)
        ORDER BY e.apellido, e.nombres)
      FROM public.miembros_grupo_vacacionales m
      JOIN public.empleados e ON e.id = m.empleado_id
      WHERE m.grupo_id = g.id), '[]'::jsonb)
  ) ORDER BY g.nombre), '[]'::jsonb)
  FROM public.grupos_vacacionales g
  WHERE g.empresa_id = empresa
$$;
--> statement-breakpoint

-- UC-44: desactivar un grupo (conserva sus datos y su auditoría).
CREATE FUNCTION private.desactivar_grupo_vacacional(p_grupo bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  UPDATE public.grupos_vacacionales SET activo = false WHERE id = p_grupo;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

-- UC-44 · RN-VAC-16: datos para calcular conflictos preexistentes de los
-- grupos activos de una empresa en un rango. Estructura plana: grupos,
-- integrantes por grupoId y vacaciones aprobadas que tocan el rango.
CREATE FUNCTION private.datos_conflictos_cobertura(empresa bigint, desde date, hasta date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'grupos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('grupoId', g.id, 'nombre', g.nombre, 'minimo', g.minimo_personas))
      FROM public.grupos_vacacionales g
      WHERE g.empresa_id = empresa AND g.activo), '[]'::jsonb),
    'integrantes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('grupoId', m.grupo_id, 'empleadoId', m.empleado_id,
        'fechaIngreso', e.fecha_ingreso, 'fechaEgreso', e.fecha_egreso))
      FROM public.miembros_grupo_vacacionales m
      JOIN public.grupos_vacacionales g ON g.id = m.grupo_id AND g.activo AND g.empresa_id = empresa
      JOIN public.empleados e ON e.id = m.empleado_id), '[]'::jsonb),
    'aprobadas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('empleadoId', s.empleado_id,
        'fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta))
      FROM public.solicitudes_vacaciones s
      WHERE s.estado = 'APROBADA' AND s.fecha_desde <= hasta AND s.fecha_hasta >= desde
        AND s.empleado_id IN (
          SELECT mm.empleado_id FROM public.miembros_grupo_vacacionales mm
          JOIN public.grupos_vacacionales g2 ON g2.id = mm.grupo_id
          WHERE g2.empresa_id = empresa AND g2.activo)), '[]'::jsonb)
  )
$$;
--> statement-breakpoint

-- UC-24 (preview al elegir fechas, sin bloqueo): grupos activos que contienen
-- al empleado, todos los integrantes de esos grupos, y las vacaciones
-- aprobadas/pendientes de esos integrantes que tocan el rango. Solo ids y
-- fechas, sin nombres de terceros (el mensaje no revela fuera de alcance).
CREATE FUNCTION private.datos_cobertura_solicitud(empleado bigint, desde date, hasta date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH grupos_del_empleado AS (
    SELECT g.id FROM public.grupos_vacacionales g
    JOIN public.miembros_grupo_vacacionales mx ON mx.grupo_id = g.id
    WHERE g.activo AND mx.empleado_id = empleado
  )
  SELECT jsonb_build_object(
    'grupos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('grupoId', g.id, 'nombre', g.nombre, 'minimo', g.minimo_personas))
      FROM public.grupos_vacacionales g
      WHERE g.id IN (SELECT id FROM grupos_del_empleado)), '[]'::jsonb),
    'integrantes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('grupoId', m.grupo_id, 'empleadoId', m.empleado_id,
        'fechaIngreso', e.fecha_ingreso, 'fechaEgreso', e.fecha_egreso))
      FROM public.miembros_grupo_vacacionales m
      JOIN public.empleados e ON e.id = m.empleado_id
      WHERE m.grupo_id IN (SELECT id FROM grupos_del_empleado)), '[]'::jsonb),
    'aprobadas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('empleadoId', s.empleado_id,
        'fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta))
      FROM public.solicitudes_vacaciones s
      WHERE s.estado = 'APROBADA' AND s.fecha_desde <= hasta AND s.fecha_hasta >= desde
        AND s.empleado_id IN (
          SELECT mm.empleado_id FROM public.miembros_grupo_vacacionales mm
          WHERE mm.grupo_id IN (SELECT id FROM grupos_del_empleado))), '[]'::jsonb),
    'pendientes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('empleadoId', s.empleado_id,
        'fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta))
      FROM public.solicitudes_vacaciones s
      WHERE s.estado = 'SOLICITADA' AND s.fecha_desde <= hasta AND s.fecha_hasta >= desde
        AND s.empleado_id IN (
          SELECT mm.empleado_id FROM public.miembros_grupo_vacacionales mm
          WHERE mm.grupo_id IN (SELECT id FROM grupos_del_empleado))), '[]'::jsonb)
  )
$$;
--> statement-breakpoint

-- UC-24: bloquea los grupos activos del empleado para serializar la decisión
-- (el caso de uso la invoca dentro de la transacción, antes de leer datos).
CREATE FUNCTION private.bloquear_grupos_de(empleado bigint)
RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT 1 FROM public.grupos_vacacionales g
  JOIN public.miembros_grupo_vacacionales m ON m.grupo_id = g.id
  WHERE g.activo AND m.empleado_id = empleado
  ORDER BY g.id FOR UPDATE OF g
$$;
--> statement-breakpoint

-- UC-25 (RN-VAC-15): datos al aprobar, con FOR UPDATE sobre los grupos
-- afectados para serializar aprobaciones simultáneas. Estructura plana como en
-- datos_cobertura_solicitud, más los datos de la solicitud en revisión.
CREATE FUNCTION private.datos_cobertura_aprobacion(solicitud bigint)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  la_solicitud record;
  grupos_ids bigint[];
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('vacaciones:aprobar' = ANY(actor.permisos)) THEN
    RETURN NULL;
  END IF;

  SELECT f.empleado_id, f.fecha_desde, f.fecha_hasta INTO la_solicitud
  FROM public.solicitudes_vacaciones f WHERE f.id = solicitud;
  IF NOT FOUND THEN RETURN NULL; END IF;

  -- Serializa las decisiones sobre los grupos afectados (RN-VAC-15).
  SELECT array_agg(DISTINCT m.grupo_id) INTO grupos_ids
  FROM public.miembros_grupo_vacacionales m
  WHERE m.empleado_id = la_solicitud.empleado_id;

  IF grupos_ids IS NOT NULL THEN
    PERFORM g.id FROM public.grupos_vacacionales g
    WHERE g.id = ANY(grupos_ids) AND g.activo FOR UPDATE;
  END IF;

  RETURN jsonb_build_object(
    'solicitud', jsonb_build_object('empleadoId', la_solicitud.empleado_id,
      'fechaDesde', la_solicitud.fecha_desde, 'fechaHasta', la_solicitud.fecha_hasta),
    'grupos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('grupoId', g.id, 'nombre', g.nombre, 'minimo', g.minimo_personas))
      FROM public.grupos_vacacionales g
      WHERE g.activo AND g.id = ANY(grupos_ids)), '[]'::jsonb),
    'integrantes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('grupoId', m.grupo_id, 'empleadoId', m.empleado_id,
        'fechaIngreso', e.fecha_ingreso, 'fechaEgreso', e.fecha_egreso))
      FROM public.miembros_grupo_vacacionales m
      JOIN public.empleados e ON e.id = m.empleado_id
      WHERE m.grupo_id = ANY(grupos_ids)), '[]'::jsonb),
    'aprobadas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('empleadoId', s.empleado_id,
        'fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta))
      FROM public.solicitudes_vacaciones s
      WHERE s.estado = 'APROBADA' AND s.id <> datos_cobertura_aprobacion.solicitud
        AND s.empleado_id IN (SELECT mm.empleado_id FROM public.miembros_grupo_vacacionales mm
          WHERE mm.grupo_id = ANY(grupos_ids))
        AND s.fecha_desde <= la_solicitud.fecha_hasta
        AND s.fecha_hasta >= la_solicitud.fecha_desde), '[]'::jsonb),
    'pendientes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('empleadoId', s.empleado_id,
        'fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta))
      FROM public.solicitudes_vacaciones s
      WHERE s.estado = 'SOLICITADA' AND s.id <> datos_cobertura_aprobacion.solicitud
        AND s.empleado_id IN (SELECT mm.empleado_id FROM public.miembros_grupo_vacacionales mm
          WHERE mm.grupo_id = ANY(grupos_ids))
        AND s.fecha_desde <= la_solicitud.fecha_hasta
        AND s.fecha_hasta >= la_solicitud.fecha_desde), '[]'::jsonb)
  );
END;
$$;
--> statement-breakpoint

-- RLS: los grupos los ven quienes tienen vacaciones:administrar.
CREATE FUNCTION private.grupos_vacacionales_visibles()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  )
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_grupo_vacacional(bigint, bigint, text, smallint, boolean, bigint[]),
  private.grupos_vacacionales_config(bigint), private.desactivar_grupo_vacacional(bigint),
  private.datos_conflictos_cobertura(bigint, date, date),
  private.datos_cobertura_solicitud(bigint, date, date), private.bloquear_grupos_de(bigint),
  private.datos_cobertura_aprobacion(bigint), private.grupos_vacacionales_visibles()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_grupo_vacacional(bigint, bigint, text, smallint, boolean, bigint[]),
  private.grupos_vacacionales_config(bigint), private.desactivar_grupo_vacacional(bigint),
  private.datos_conflictos_cobertura(bigint, date, date),
  private.datos_cobertura_solicitud(bigint, date, date), private.bloquear_grupos_de(bigint),
  private.datos_cobertura_aprobacion(bigint), private.grupos_vacacionales_visibles() TO rrhh_app;
--> statement-breakpoint

GRANT SELECT ON TABLE public.grupos_vacacionales, public.miembros_grupo_vacacionales TO rrhh_app;
CREATE POLICY grupos_vacacionales_lectura ON public.grupos_vacacionales FOR SELECT TO rrhh_app
  USING (private.grupos_vacacionales_visibles());
CREATE POLICY miembros_grupo_vacacionales_lectura ON public.miembros_grupo_vacacionales FOR SELECT TO rrhh_app
  USING (private.grupos_vacacionales_visibles());
--> statement-breakpoint

-- RN-VAC-13 · RN-AUD-02: alta, edición y baja de grupos e integrantes auditadas.
CREATE TRIGGER auditar_grupos_vacacionales
  AFTER INSERT OR UPDATE OR DELETE ON public.grupos_vacacionales
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_miembros_grupo_vacacionales
  AFTER INSERT OR UPDATE OR DELETE ON public.miembros_grupo_vacacionales
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
