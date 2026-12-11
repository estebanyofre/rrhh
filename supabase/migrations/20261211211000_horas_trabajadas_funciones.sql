-- M2.3 · Horas trabajadas: recargos (UC-43), carga con estado y corrección
-- (UC-29 v2), lectura del período y políticas RLS + auditoría.

-- UC-43 · RN-LIQ-26: guarda un recargo con vigencia; cierra el vigente el día
-- previo y abre el nuevo en la misma transacción, con bloqueo por tipo.
CREATE FUNCTION private.guardar_recargo_horas(empresa bigint, tipo text, tasa int, desde date, motivo_op text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  previo record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conceptos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = empresa) THEN
    RETURN 'ORG-EMPRESA-NO-ENCONTRADA';
  END IF;

  SELECT id, vigente_desde INTO previo FROM public.recargos_horas
    WHERE empresa_id = empresa
      AND recargos_horas.tipo = guardar_recargo_horas.tipo::public.recargo_horas_tipo
      AND vigente_hasta IS NULL
    FOR UPDATE;
  IF FOUND THEN
    IF desde <= previo.vigente_desde THEN RETURN 'LIQ-RECARGO-VIGENCIA-SOLAPADA'; END IF;
    UPDATE public.recargos_horas SET vigente_hasta = desde - 1 WHERE id = previo.id;
  END IF;

  BEGIN
    INSERT INTO public.recargos_horas (empresa_id, tipo, tasa_milesimas, vigente_desde, motivo)
      VALUES (empresa, tipo::public.recargo_horas_tipo, tasa, desde,
        NULLIF(btrim(coalesce(motivo_op, '')), ''));
  EXCEPTION WHEN others THEN
    RETURN 'LIQ-RECARGO-INVALIDO';
  END;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

-- Lectura de recargos vigentes para la propuesta (RN-LIQ-26).
CREATE FUNCTION private.recargos_vigentes(empresa bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'tipo', r.tipo, 'milesimas', r.tasa_milesimas, 'vigenteDesde', r.vigente_desde
  ) ORDER BY r.tipo), '[]'::jsonb)
  FROM public.recargos_horas r
  WHERE r.empresa_id = empresa AND r.vigente_hasta IS NULL
$$;
--> statement-breakpoint

-- UC-29 v2 · RN-LIQ-30 y RN-LIQ-32: confirma o corrige la carga del período
-- con motivo y auditoría; una planilla pagada congela la carga.
CREATE FUNCTION private.guardar_carga_horas(objetivo bigint, anio int, mes int, horas numeric, motivo text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  periodo bigint;
  pagada boolean;
  previo record;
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

  IF horas < 0 OR horas IS NULL THEN RETURN 'LIQ-HORAS-INVALIDAS'; END IF;
  IF motivo IS NULL OR btrim(motivo) = '' THEN RETURN 'LIQ-MOTIVO-REQUERIDO'; END IF;

  SELECT p.id INTO periodo
  FROM public.periodos_liquidacion p
  WHERE p.anio = guardar_carga_horas.anio AND p.mes = guardar_carga_horas.mes;
  IF NOT FOUND THEN
    -- El período se crea a pedido, como en el flujo anterior de UC-29.
    INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
    SELECT un.empresa_id, anio, mes, make_date(anio, mes, 1),
      (make_date(anio, mes, 1) + interval '1 month - 1 day')::date
    FROM public.empleado_unidad_negocio u
    JOIN public.unidades_negocio un ON un.id = u.unidad_negocio_id
    WHERE u.empleado_id = objetivo
    ORDER BY u.vigente_desde DESC LIMIT 1
    RETURNING id INTO periodo;
  END IF;
  IF periodo IS NULL THEN RETURN 'LIQ-PERIODO-INVALIDO'; END IF;

  -- RN-LIQ-32: la planilla pagada conserva las horas; no se editan.
  SELECT EXISTS (SELECT 1 FROM public.planillas pl
    WHERE pl.periodo_id = periodo AND pl.estado = 'PAGADA') INTO pagada;
  IF pagada THEN RETURN 'LIQ-PERIODO-PAGADO'; END IF;

  SELECT c.id INTO previo FROM public.cargas_horarias c
  WHERE c.empleado_id = objetivo AND c.periodo_id = periodo FOR UPDATE;

  IF FOUND THEN
    UPDATE public.cargas_horarias
      SET horas = guardar_carga_horas.horas, motivo = NULLIF(btrim(guardar_carga_horas.motivo), ''),
          corregido_por = actor.id, corregido_en = now()
      WHERE id = previo.id;
  ELSE
    -- RN-LIQ-32: el origen queda marcado; MANUAL cuando el legajo no tiene
    -- horario configurado (la carga manual conserva su marca).
    INSERT INTO public.cargas_horarias (empleado_id, periodo_id, horas, origen, motivo, cargado_por, corregido_por, corregido_en)
      SELECT objetivo, periodo, horas,
        CASE WHEN EXISTS (SELECT 1 FROM public.empleado_horarios h WHERE h.empleado_id = objetivo)
          THEN 'HORARIO' ELSE 'MANUAL' END::public.origen_horas,
        -- La primera confirmación no es una corrección: el motivo se guarda
        -- solo cuando reemplaza una carga previa (RN-LIQ-30/32).
        NULL, actor.id, actor.id, now();
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

-- UC-29 v2 · RN-LIQ-27 a RN-LIQ-31: datos del período por empleado, dentro del
-- alcance (un jefe, su unidad). Los horarios del legajo se leen aparte con
-- private.horarios_de_empleado (espejo del lector de TK-22).
CREATE FUNCTION private.datos_horas_periodo(anio int, mes int)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH fecha AS (
    SELECT make_date(anio, mes, 1) AS desde,
           (make_date(anio, mes, 1) + interval '1 month - 1 day')::date AS hasta,
           (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy
  ), actor_x AS (
    SELECT * FROM private.contexto_usuario() LIMIT 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'empleadoId', e.id, 'legajo', e.legajo,
    'nombreCompleto', e.nombres || ' ' || e.apellido,
    'categoria', cat.nombre,
    'modalidad', cat.modalidad,
    'precioHoraCentavos', CASE WHEN cat.modalidad = 'HORARIA' THEN
      (SELECT (p.importe * 100)::bigint FROM public.categoria_precios p
        JOIN public.empleado_categorias ec ON ec.categoria_id = p.categoria_id
        WHERE ec.empleado_id = e.id AND p.vigente_hasta IS NULL LIMIT 1)
      ELSE NULL END,
    'fechaIngreso', e.fecha_ingreso, 'fechaEgreso', e.fecha_egreso,
    'empresaId', (SELECT un.empresa_id FROM public.empleado_unidad_negocio u
      JOIN public.unidades_negocio un ON un.id = u.unidad_negocio_id
      WHERE u.empleado_id = e.id AND u.vigente_desde <= fecha.hoy
        AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy) LIMIT 1),
    'faltas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('fechaDesde', f.fecha_desde, 'fechaHasta', f.fecha_hasta,
        'descuentaSueldo', f.descuenta_sueldo, 'estadoJustificacion', f.estado_justificacion))
      FROM public.faltas f
      WHERE f.empleado_id = e.id AND f.fecha_desde <= fecha.hasta AND f.fecha_hasta >= fecha.desde), '[]'::jsonb),
    'adicionales', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('fecha', ha.fecha, 'minutos', ha.minutos,
        'tramo', CASE WHEN ha.tramo_desde IS NULL THEN NULL
          ELSE jsonb_build_object('desde', ha.tramo_desde, 'hasta', ha.tramo_hasta) END))
      FROM public.horas_adicionales ha
      WHERE ha.empleado_id = e.id AND ha.fecha BETWEEN fecha.desde AND fecha.hasta), '[]'::jsonb),
    'vacaciones', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta))
      FROM public.solicitudes_vacaciones s
      WHERE s.empleado_id = e.id AND s.estado = 'APROBADA'
        AND s.fecha_desde <= fecha.hasta AND s.fecha_hasta >= fecha.desde), '[]'::jsonb),
    'carga', (SELECT jsonb_build_object(
      'horas', c.horas, 'origen', c.origen, 'motivo', c.motivo,
      'corregidoPor', c.corregido_por, 'corregidoEn', c.corregido_en)
      FROM public.cargas_horarias c
      JOIN public.periodos_liquidacion p ON p.id = c.periodo_id
      WHERE c.empleado_id = e.id AND p.anio = datos_horas_periodo.anio AND p.mes = datos_horas_periodo.mes),
    'pagada', EXISTS (SELECT 1 FROM public.planillas pl
      JOIN public.periodos_liquidacion p ON p.id = pl.periodo_id
      WHERE p.anio = datos_horas_periodo.anio AND p.mes = datos_horas_periodo.mes AND pl.estado = 'PAGADA')
  ) ORDER BY e.apellido, e.nombres), '[]'::jsonb)
  FROM public.empleados e
  CROSS JOIN fecha
  CROSS JOIN actor_x
  LEFT JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
    AND ec.vigente_desde <= fecha.hoy AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.categorias cat ON cat.id = ec.categoria_id
  WHERE actor_x.usuario_activo AND actor_x.perfil_activo AND 'horas:cargar' = ANY(actor_x.permisos)
    AND CASE actor_x.perfil
      WHEN 'JEFE_UNIDAD' THEN EXISTS (
        SELECT 1 FROM public.empleado_unidad_negocio u
        WHERE u.empleado_id = e.id AND u.unidad_negocio_id::text = ANY(actor_x.unidades)
          AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy))
      ELSE actor_x.perfil IN ('ADMIN', 'RRHH')
    END
$$;
--> statement-breakpoint

-- Horarios del legajo en el formato del dominio (espejo del lector de TK-22).
CREATE FUNCTION private.horarios_de_empleado(empleado bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH vigencias AS (
    SELECT h.id::text AS id, h.vigente_desde::text AS vigente_desde,
      h.vigente_hasta::text AS vigente_hasta, h.semanas_ciclo
    FROM public.empleado_horarios h WHERE h.empleado_id = empleado
  ), reglas AS (
    SELECT r.horario_id::text AS horario_id, r.tipo, r.dia_semana, r.semana_ciclo, r.ocurrencia,
      coalesce(jsonb_agg(jsonb_build_object('desde', t.minuto_desde, 'hasta', t.minuto_hasta) order by t.minuto_desde)
        filter (where t.id is not null), '[]'::jsonb) AS tramos
    FROM public.empleado_horario_reglas r
    left join public.empleado_horario_tramos t on t.regla_id = r.id
    WHERE r.horario_id IN (select id from public.empleado_horarios where empleado_id = empleado)
    group by r.id, r.horario_id, r.tipo, r.dia_semana, r.semana_ciclo, r.ocurrencia
  ), excepciones AS (
    SELECT x.horario_id::text AS horario_id, x.fecha::text AS fecha, x.sin_jornada,
      coalesce(jsonb_agg(jsonb_build_object('desde', t.minuto_desde, 'hasta', t.minuto_hasta) order by t.minuto_desde)
        filter (where t.id is not null), '[]'::jsonb) AS tramos
    FROM public.empleado_horario_excepciones x
    left join public.empleado_horario_tramos t on t.excepcion_id = x.id
    WHERE x.horario_id IN (select id from public.empleado_horarios where empleado_id = empleado)
    group by x.id, x.horario_id, x.fecha, x.sin_jornada
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'vigenteDesde', v.vigente_desde, 'vigenteHasta', v.vigente_hasta, 'semanasCiclo', v.semanas_ciclo,
    'reglasSemanales', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'diaSemana', r.dia_semana, 'semanaCiclo', coalesce(r.semana_ciclo, 1), 'tramos', r.tramos))
      FROM reglas r WHERE r.horario_id = v.id AND r.tipo = 'SEMANAL'), '[]'::jsonb),
    'reglasMensuales', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'diaSemana', r.dia_semana, 'ocurrencia', coalesce(r.ocurrencia, 1), 'tramos', r.tramos))
      FROM reglas r WHERE r.horario_id = v.id AND r.tipo = 'MENSUAL'), '[]'::jsonb),
    'excepciones', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'fecha', x.fecha, 'sinJornada', x.sin_jornada, 'tramos', x.tramos))
      FROM excepciones x WHERE x.horario_id = v.id), '[]'::jsonb)
  ) ORDER BY v.vigente_desde DESC), '[]'::jsonb)
  FROM vigencias v
$$;
--> statement-breakpoint

-- Lectura de la carga del período con alcance de horas:cargar (el INSERT y el
-- UPDATE van por private.guardar_carga_horas, que es SECURITY DEFINER).
CREATE FUNCTION private.empleado_visible_horas(objetivo bigint)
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
            AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy))
        ELSE actor.perfil IN ('ADMIN', 'RRHH')
      END
  )
$$;
--> statement-breakpoint

CREATE FUNCTION private.recargos_visibles()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND ('horas:cargar' = ANY(actor.permisos) OR 'conceptos:administrar' = ANY(actor.permisos))
  )
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_recargo_horas(bigint, text, int, date, text),
  private.recargos_vigentes(bigint), private.guardar_carga_horas(bigint, int, int, numeric, text),
  private.datos_horas_periodo(int, int), private.horarios_de_empleado(bigint),
  private.empleado_visible_horas(bigint), private.recargos_visibles()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_recargo_horas(bigint, text, int, date, text),
  private.recargos_vigentes(bigint), private.guardar_carga_horas(bigint, int, int, numeric, text),
  private.datos_horas_periodo(int, int), private.horarios_de_empleado(bigint),
  private.empleado_visible_horas(bigint), private.recargos_visibles() TO rrhh_app;
--> statement-breakpoint

GRANT SELECT ON TABLE public.recargos_horas TO rrhh_app;
CREATE POLICY recargos_horas_lectura ON public.recargos_horas FOR SELECT TO rrhh_app
  USING (private.recargos_visibles());
--> statement-breakpoint

CREATE POLICY cargas_horarias_lectura ON public.cargas_horarias FOR SELECT TO rrhh_app
  USING (private.empleado_visible_horas(empleado_id));
--> statement-breakpoint

-- RN-LIQ-26: recargos iniciales del art. 201 LCT 20.744 al crear la empresa,
-- con advertencia de validación del contador en la pantalla.
CREATE FUNCTION private.inicializar_recargos_horas()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.recargos_horas (empresa_id, tipo, tasa_milesimas, vigente_desde, motivo)
  VALUES
    (NEW.id, 'HABIL', 50000, date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'Art. 201 LCT 20.744, valor inicial a validar por el contador'),
    (NEW.id, 'SABADO', 100000, date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'Art. 201 LCT 20.744, valor inicial a validar por el contador'),
    (NEW.id, 'DOMINGO', 100000, date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'Art. 201 LCT 20.744, valor inicial a validar por el contador'),
    (NEW.id, 'FERIADO', 100000, date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'Art. 201 LCT 20.744, valor inicial a validar por el contador');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.inicializar_recargos_horas() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
CREATE TRIGGER inicializar_recargos_horas
  AFTER INSERT ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION private.inicializar_recargos_horas();
--> statement-breakpoint

-- RN-LIQ-30 y RN-LIQ-32 · RN-AUD-02: cambios de recargos y de carga auditados.
CREATE TRIGGER auditar_recargos_horas
  AFTER INSERT OR UPDATE OR DELETE ON public.recargos_horas
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_cargas_horarias
  AFTER INSERT OR UPDATE OR DELETE ON public.cargas_horarias
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
