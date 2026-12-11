-- M2.2 · Horas adicionales: función de escritura transaccional, lectura con
-- alcance, políticas RLS y auditoría (UC-42, RN-HOR-11 y RN-HOR-12).

-- Un tramo cubre [desde, hasta) o, si cruza medianoche, [desde, 1440) y
-- [0, hasta). Los segmentos permiten comparar solapes sin un rango simple.
CREATE FUNCTION private.tramo_segmentos(desde int, hasta int)
RETURNS TABLE(inicio int, fin int)
LANGUAGE sql IMMUTABLE PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT desde, CASE WHEN hasta > desde THEN hasta ELSE 1440 END
  UNION ALL
  SELECT CASE WHEN hasta > desde THEN 1440 ELSE 0 END, CASE WHEN hasta > desde THEN 1440 ELSE hasta END
$$;

CREATE FUNCTION private.guardar_horas_adicionales(
  objetivo bigint, fecha date, modo text, minutos smallint,
  tramo_desde smallint, tramo_hasta smallint, motivo text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('horas:cargar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil = 'JEFE_UNIDAD' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio u
      WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
        AND u.vigente_desde <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
        AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date)
    ) THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  ELSIF actor.perfil NOT IN ('ADMIN', 'RRHH') THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  SELECT e.id INTO empleado FROM public.empleados e WHERE e.id = objetivo;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  -- RN-HOR-11 · anti-reintento: la carga idéntica (doble envío o reintentos)
  -- se rechaza; la unicidad `nulls not distinct` repite la guarda.
  IF EXISTS (
    SELECT 1 FROM public.horas_adicionales h
    WHERE h.empleado_id = empleado AND h.fecha = guardar_horas_adicionales.fecha
      AND h.modo = guardar_horas_adicionales.modo::public.horas_adicionales_modo
      AND h.minutos IS NOT DISTINCT FROM guardar_horas_adicionales.minutos
      AND h.tramo_desde IS NOT DISTINCT FROM guardar_horas_adicionales.tramo_desde
      AND h.tramo_hasta IS NOT DISTINCT FROM guardar_horas_adicionales.tramo_hasta
  ) THEN RETURN 'HOR-HORA-DUPLICADA'; END IF;

  -- RN-HOR-11: los tramos de una fecha para el mismo empleado no se solapan.
  IF guardar_horas_adicionales.modo = 'TRAMO' AND EXISTS (
    SELECT 1
    FROM public.horas_adicionales h
    CROSS JOIN LATERAL private.tramo_segmentos(h.tramo_desde, h.tramo_hasta) AS s1
    CROSS JOIN LATERAL private.tramo_segmentos(guardar_horas_adicionales.tramo_desde, guardar_horas_adicionales.tramo_hasta) AS s2
    WHERE h.empleado_id = empleado AND h.fecha = guardar_horas_adicionales.fecha
      AND h.modo = 'TRAMO'
      AND s1.inicio < s2.fin AND s2.inicio < s1.fin
    LIMIT 1
  ) THEN RETURN 'HOR-HORA-SOLAPADA'; END IF;

  INSERT INTO public.horas_adicionales (empleado_id, fecha, modo, minutos, tramo_desde, tramo_hasta, motivo)
    VALUES (empleado, fecha, modo::public.horas_adicionales_modo, minutos, tramo_desde, tramo_hasta,
      NULLIF(btrim(guardar_horas_adicionales.motivo), ''));
  RETURN NULL;
END;
$$;

-- Lectura con alcance: quien puede cargar horas ve las cargas; un jefe, las
-- de su unidad. La verificación vive en una función SECURITY DEFINER para que
-- las políticas no requieran conceder columnas de empleados a rrhh_app.
CREATE FUNCTION private.horas_adicionales_visible(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    CROSS JOIN (SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) AS fecha
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'horas:cargar' = ANY(actor.permisos)
      AND CASE actor.perfil
        WHEN 'JEFE_UNIDAD' THEN EXISTS (
          SELECT 1 FROM public.empleado_unidad_negocio u
          WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
            AND u.vigente_desde <= fecha.hoy
            AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
        )
        ELSE actor.perfil IN ('ADMIN', 'RRHH')
      END
  )
$$;

REVOKE ALL ON FUNCTION private.guardar_horas_adicionales(bigint, date, text, smallint, smallint, smallint, text),
  private.horas_adicionales_visible(bigint), private.tramo_segmentos(int, int)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_horas_adicionales(bigint, date, text, smallint, smallint, smallint, text),
  private.horas_adicionales_visible(bigint) TO rrhh_app;

GRANT SELECT ON TABLE public.horas_adicionales TO rrhh_app;
CREATE POLICY horas_adicionales_lectura ON public.horas_adicionales FOR SELECT TO rrhh_app
  USING (private.horas_adicionales_visible(empleado_id));

-- UC-19: la falta para el cruce se lee con permiso y alcance (faltas:revisar;
-- un jefe, su unidad), como el resto de las lecturas de disciplina.
CREATE FUNCTION private.falta_para_cruce(falta bigint)
RETURNS TABLE(empleado_id bigint, fecha_desde date, fecha_hasta date,
  descuenta_sueldo boolean, estado_justificacion public.estado_justificacion)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT f.empleado_id, f.fecha_desde, f.fecha_hasta, f.descuenta_sueldo, f.estado_justificacion
  FROM public.faltas f
  CROSS JOIN (SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) AS fecha
  CROSS JOIN (SELECT * FROM private.contexto_usuario() LIMIT 1) AS actor
  WHERE f.id = falta_para_cruce.falta
    AND actor.usuario_activo AND actor.perfil_activo AND 'faltas:revisar' = ANY(actor.permisos)
    AND (actor.perfil IN ('ADMIN', 'RRHH') OR (actor.perfil = 'JEFE_UNIDAD' AND EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio u
      WHERE u.empleado_id = f.empleado_id AND u.unidad_negocio_id::text = ANY(actor.unidades)
        AND u.vigente_desde <= fecha.hoy
        AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
    )))
$$;

REVOKE ALL ON FUNCTION private.falta_para_cruce(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.falta_para_cruce(bigint) TO rrhh_app;

-- RN-HOR-12 · RN-AUD-02: cada carga queda auditada con el usuario.
CREATE TRIGGER auditar_horas_adicionales
  AFTER INSERT OR UPDATE OR DELETE ON public.horas_adicionales
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
