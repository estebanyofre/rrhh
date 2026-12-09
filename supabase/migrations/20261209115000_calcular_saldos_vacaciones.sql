-- T4.2: cálculo y consulta de saldos de vacaciones (UC-23).
-- El cálculo replica las reglas de dominio RN-VAC-02 a RN-VAC-04 en la base
-- para que la escritura sea atómica y para que un saldo con solicitudes
-- aprobadas no se recalcule (RN-VAC-12). La aplicación pura conserva las
-- mismas reglas en `src/domain/vacaciones/services/`.

CREATE FUNCTION private.calcular_saldo_vacaciones(objetivo bigint, periodo integer)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  empleado record;
  empresa bigint;
  inicio date := make_date(periodo, 1, 1);
  fin date := make_date(periodo, 12, 31);
  desde date;
  hasta date;
  trabajados integer;
  antiguedad integer;
  corresponden integer;
  actor uuid := NULLIF(pg_catalog.current_setting('app.usuario_id', true), '')::uuid;
BEGIN
  IF periodo IS NULL OR periodo < 1900 THEN RETURN 'VAC-PERIODO-INVALIDO'; END IF;

  SELECT e.id, e.fecha_ingreso, e.fecha_egreso INTO empleado
  FROM public.empleados e WHERE e.id = objetivo;
  IF NOT FOUND THEN RETURN NULL; END IF;

  -- No trabajó ninguna parte del período.
  IF empleado.fecha_ingreso > fin
     OR (empleado.fecha_egreso IS NOT NULL AND empleado.fecha_egreso < inicio) THEN
    RETURN NULL;
  END IF;

  -- RN-VAC-12: un saldo con solicitudes aprobadas conserva sus días.
  IF EXISTS (
    SELECT 1 FROM public.solicitudes_vacaciones s
    WHERE s.empleado_id = objetivo AND s.anio_periodo = periodo AND s.estado = 'APROBADA'
  ) THEN
    RETURN NULL;
  END IF;

  IF (SELECT count(*) FROM public.empresas) <> 1 THEN RETURN 'VAC-EMPRESA-INVALIDA'; END IF;
  SELECT id INTO empresa FROM public.empresas LIMIT 1;

  desde := GREATEST(empleado.fecha_ingreso, inicio);
  hasta := LEAST(COALESCE(empleado.fecha_egreso, fin), fin);
  trabajados := (hasta - desde) + 1;
  antiguedad := periodo - EXTRACT(YEAR FROM empleado.fecha_ingreso)::int;

  IF empleado.fecha_ingreso <= inicio
     AND (empleado.fecha_egreso IS NULL OR empleado.fecha_egreso >= fin) THEN
    -- RN-VAC-02 y RN-VAC-03: año completo, días de la escala al 31 de diciembre.
    SELECT x.dias INTO corresponden
    FROM public.escalas_antiguedad x
    WHERE x.empresa_id = empresa AND antiguedad >= x.anios_desde
      AND (x.anios_hasta IS NULL OR antiguedad <= x.anios_hasta)
    LIMIT 1;
    IF NOT FOUND THEN RETURN 'VAC-ESCALA-INCOMPLETA'; END IF;
  ELSE
    -- RN-VAC-04: año parcial, un día por cada veinte días trabajados.
    corresponden := trabajados / 20;
  END IF;

  INSERT INTO public.vacaciones_saldos (
    empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados, calculado_por
  ) VALUES (
    objetivo, periodo, corresponden::smallint, antiguedad::smallint, trabajados::smallint, actor
  )
  ON CONFLICT (empleado_id, anio_periodo) DO UPDATE
  SET dias_corresponden = EXCLUDED.dias_corresponden,
      anios_antiguedad = EXCLUDED.anios_antiguedad,
      dias_trabajados = EXCLUDED.dias_trabajados,
      calculado_por = EXCLUDED.calculado_por,
      calculado_en = now();
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.calcular_saldos_vacaciones(periodo integer)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  objetivo bigint;
  resultado text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF periodo IS NULL OR periodo < 1900 THEN RETURN 'VAC-PERIODO-INVALIDO'; END IF;

  FOR objetivo IN
    SELECT e.id FROM public.empleados e
    WHERE e.fecha_ingreso <= make_date(periodo, 12, 31)
      AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= make_date(periodo, 1, 1))
    ORDER BY e.id
  LOOP
    resultado := private.calcular_saldo_vacaciones(objetivo, periodo);
    IF resultado IS NOT NULL THEN RETURN resultado; END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.consultar_saldos_vacaciones(periodo integer)
RETURNS TABLE (
  empleado_id bigint,
  legajo text,
  apellido text,
  nombres text,
  anio_periodo smallint,
  dias_corresponden smallint,
  anios_antiguedad smallint,
  dias_trabajados smallint,
  dias_usados integer,
  dias_pendientes integer,
  calculado_en timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.empleado_id, e.legajo, e.apellido, e.nombres, s.anio_periodo,
    s.dias_corresponden, s.anios_antiguedad, s.dias_trabajados,
    COALESCE(a.usados, 0)::integer AS dias_usados,
    GREATEST(s.dias_corresponden::integer - COALESCE(a.usados, 0), 0) AS dias_pendientes,
    s.calculado_en
  FROM public.vacaciones_saldos s
  JOIN public.empleados e ON e.id = s.empleado_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(sum(v.dias), 0)::integer AS usados
    FROM public.solicitudes_vacaciones v
    WHERE v.empleado_id = s.empleado_id AND v.anio_periodo = s.anio_periodo
      AND v.estado = 'APROBADA'
  ) a ON true
  WHERE s.anio_periodo = periodo AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  )
  ORDER BY e.apellido, e.nombres, e.id
$$;

-- El cálculo puntual solo lo invocan las funciones protegidas.
REVOKE ALL ON FUNCTION private.calcular_saldo_vacaciones(bigint, integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.calcular_saldos_vacaciones(integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.consultar_saldos_vacaciones(integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.calcular_saldos_vacaciones(integer) TO rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_saldos_vacaciones(integer) TO rrhh_app;

-- UC-10 · T4.2: al registrar la baja se calcula el saldo del período en curso
-- dentro de la misma transacción.
CREATE OR REPLACE FUNCTION private.registrar_baja_empleado(objetivo bigint, egreso date)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ingreso date;
  resultado text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  -- Comparte el bloqueo con los cambios de unidad y categoría.
  SELECT e.fecha_ingreso INTO ingreso
  FROM public.empleados e
  WHERE e.id = objetivo AND e.fecha_egreso IS NULL
    AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE;
  IF NOT FOUND OR egreso IS NULL OR egreso <= ingreso THEN RETURN 'EMP-BAJA-INVALIDA'; END IF;

  -- Una baja no borra asignaciones ni deja vigencias posteriores al egreso.
  IF EXISTS (SELECT 1 FROM public.empleado_unidad_negocio WHERE empleado_id = objetivo AND vigente_desde > egreso)
     OR EXISTS (SELECT 1 FROM public.empleado_categorias WHERE empleado_id = objetivo AND vigente_desde > egreso) THEN
    RETURN 'EMP-BAJA-INVALIDA';
  END IF;

  UPDATE public.empleado_unidad_negocio SET vigente_hasta = egreso
  WHERE empleado_id = objetivo AND vigente_desde <= egreso
    AND (vigente_hasta IS NULL OR vigente_hasta > egreso);

  UPDATE public.empleado_categorias SET vigente_hasta = egreso
  WHERE empleado_id = objetivo AND vigente_desde <= egreso
    AND (vigente_hasta IS NULL OR vigente_hasta > egreso);

  UPDATE public.empleados SET fecha_egreso = egreso WHERE id = objetivo;

  resultado := private.calcular_saldo_vacaciones(objetivo, EXTRACT(YEAR FROM egreso)::smallint);
  IF resultado IS NOT NULL THEN RETURN resultado; END IF;
  RETURN NULL;
END;
$$;
