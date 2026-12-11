-- TK-27 · M4.2: la generación lee la configuración vigente por categoría, el
-- desglose de faltas del presentismo (injustificadas eliminan, justificadas o
-- pendientes prorratean), la decisión previa del borrador, y guarda las
-- propuestas. Las líneas de planilla dejan de tratar el presentismo aplicado
-- como ajuste manual (RN-LIQ-39: ninguna propuesta se suma sola).

CREATE OR REPLACE FUNCTION private.datos_generacion_planilla(periodo bigint, empleado bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  borrador bigint := private.bloquear_planilla_para_regenerar(periodo, empleado);
BEGIN
  RETURN (
    WITH periodo_actual AS (
      SELECT p.*, e.base_dias_mes
      FROM public.periodos_liquidacion p JOIN public.empresas e ON e.id = p.empresa_id
      WHERE p.id = periodo
    ), empleados AS (
      SELECT e.id, jsonb_build_object(
        'empleadoId', e.id, 'legajo', e.legajo, 'nombre', concat_ws(', ', e.apellido, e.nombres),
        'cuitCuil', e.cuit_cuil, 'cbu', e.cbu, 'aliasBancario', e.alias_bancario,
        'unidadId', u.id, 'unidadNombre', u.nombre,
        'categoriaNombre', c.nombre,
        'diasActividad', actividad.hasta - actividad.desde + 1,
        'diasPeriodo', p.fecha_hasta - p.fecha_desde + 1,
        'datos', jsonb_build_object(
          'periodoDesde', p.fecha_desde, 'periodoHasta', p.fecha_hasta,
          'ingreso', e.fecha_ingreso, 'egreso', e.fecha_egreso,
          'baseDiasMes', p.base_dias_mes, 'diasFalta', faltas.dias,
          'faltasPendientes', faltas.pendientes, 'centesimasHoras', (h.horas * 100)::integer,
          'tieneCuitCuil', e.cuit_cuil IS NOT NULL,
          'tieneCbu', e.cbu IS NOT NULL, 'tieneAlias', nullif(btrim(e.alias_bancario), '') IS NOT NULL,
          'formaPagoPredeterminada', jsonb_build_object('id', fp.id,
            'porcentajeRd', (fp.porcentaje_rd * 100)::integer, 'porcentajeMt', (fp.porcentaje_mt * 100)::integer),
          'formaPagoElegida', CASE WHEN previa.forma_pago_elegida THEN jsonb_build_object(
            'id', previa.forma_pago_id, 'porcentajeRd', (previa.porcentaje_rd * 100)::integer,
            'porcentajeMt', (previa.porcentaje_mt * 100)::integer
          ) END,
          'categorias', CASE WHEN c.id IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object(
            'categoriaId', c.id, 'desde', ec.vigente_desde, 'hasta', ec.vigente_hasta, 'modalidad', c.modalidad
          )) END,
          'precios', precios.datos, 'conceptos', tasas_empleado.datos
        ),
        'presentismo', presentismo_config.datos,
        'presentismoFaltas', faltas_presentismo.datos,
        'presentismoPrevio', previa_pp.datos,
        'horarios', horarios_empleado.datos
      ) AS datos
      FROM periodo_actual p
      JOIN public.formas_pago fp ON fp.empresa_id = p.empresa_id
      JOIN public.empleados e ON e.forma_pago_default_id = fp.id
      LEFT JOIN public.lineas_planilla previa ON previa.planilla_id = borrador AND previa.empleado_id = e.id
      CROSS JOIN LATERAL (
        SELECT greatest(p.fecha_desde, e.fecha_ingreso) AS desde,
               least(p.fecha_hasta, e.fecha_egreso) AS hasta
      ) actividad
      LEFT JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
        AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> actividad.desde
      LEFT JOIN public.unidades_negocio u ON u.id = eu.unidad_negocio_id AND u.empresa_id = p.empresa_id
      LEFT JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
        AND daterange(ec.vigente_desde, ec.vigente_hasta, '[]') @> actividad.desde
      LEFT JOIN public.categorias c ON c.id = ec.categoria_id AND c.empresa_id = p.empresa_id
      LEFT JOIN public.cargas_horarias h ON h.empleado_id = e.id AND h.periodo_id = p.id
      CROSS JOIN LATERAL (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'categoriaId', cp.categoria_id, 'precioId', cp.id, 'desde', cp.vigente_desde,
          'hasta', cp.vigente_hasta, 'importeCentavos', (cp.importe * 100)::bigint
        ) ORDER BY cp.vigente_desde), '[]'::jsonb) AS datos
        FROM public.categoria_precios cp
        WHERE cp.categoria_id = c.id AND cp.vigente_desde <= p.fecha_hasta
      ) precios
      CROSS JOIN LATERAL (
        SELECT coalesce(sum(least(f.fecha_hasta, actividad.hasta) - greatest(f.fecha_desde, actividad.desde) + 1)
            FILTER (WHERE f.descuenta_sueldo AND f.estado_justificacion <> 'JUSTIFICADA'), 0) AS dias,
          coalesce(bool_or(f.estado_justificacion = 'PENDIENTE_REVISION'), false) AS pendientes
        FROM public.faltas f
        WHERE f.empleado_id = e.id AND f.fecha_desde <= actividad.hasta AND f.fecha_hasta >= actividad.desde
      ) faltas
      -- M4.1: aportes y contribuciones de la empresa, más los conceptos
      -- configurables con asignación vigente al empleado o a su categoría
      -- (RN-LIQ-33: el catálogo no aplica solo).
      CROSS JOIN LATERAL (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'codigo', c2.codigo, 'tipo', c2.tipo, 'tasa', (v.tasa * 1000)::integer,
          'desde', v.vigente_desde, 'hasta', v.vigente_hasta,
          'conceptoId', c2.id, 'valorId', v.id, 'nombre', c2.nombre, 'orden', c2.orden,
          'etapa', v.etapa, 'base', v.base, 'forma', v.forma,
          'montoCentavos', v.monto_centavos,
          'ordenAplicacion', coalesce(v.orden_aplicacion, c2.orden)
        ) ORDER BY coalesce(v.orden_aplicacion, c2.orden), c2.id, v.vigente_desde), '[]'::jsonb) AS datos
        FROM public.conceptos c2
        JOIN public.conceptos_valores v ON v.concepto_id = c2.id
        WHERE c2.empresa_id = p.empresa_id
          AND v.vigente_desde <= p.fecha_hasta
          AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= p.fecha_desde)
          AND (
            c2.tipo IN ('APORTE', 'CONTRIBUCION')
            OR EXISTS (
              SELECT 1 FROM public.conceptos_asignaciones a
              WHERE a.concepto_id = c2.id
                AND daterange(a.vigente_desde, COALESCE(a.vigente_hasta, 'infinity'::date), '[]') @> p.fecha_desde
                AND (a.empleado_id = e.id OR a.categoria_id = c.id)
            )
          )
      ) tasas_empleado
      -- M4.2: configuración vigente de presentismo para la categoría.
      LEFT JOIN LATERAL (
        SELECT jsonb_build_object(
          'forma', pr.forma, 'base', pr.base, 'tasa', (pr.tasa * 1000)::integer,
          'montoCentavos', pr.monto_centavos, 'vigenteDesde', pr.vigente_desde
        ) AS datos
        FROM public.presentismos pr
        WHERE pr.categoria_id = c.id
          AND daterange(pr.vigente_desde, COALESCE(pr.vigente_hasta, 'infinity'::date), '[]') @> actividad.desde
        LIMIT 1
      ) presentismo_config ON true
      LEFT JOIN LATERAL (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'fechaDesde', f.fecha_desde, 'fechaHasta', f.fecha_hasta,
          'estadoJustificacion', f.estado_justificacion
        ) ORDER BY f.fecha_desde), '[]'::jsonb) AS datos
        FROM public.faltas f
        WHERE f.empleado_id = e.id AND f.fecha_desde <= actividad.hasta AND f.fecha_hasta >= actividad.desde
      ) faltas_presentismo ON true
      -- M4.2: la decisión previa del borrador (para conservarla al recalcular).
      LEFT JOIN LATERAL (
        SELECT jsonb_build_object(
          'estado', pp.estado, 'importeCentavos', pp.importe_centavos,
          'forma', pp.forma, 'base', pp.base, 'tasa', (pp.tasa * 1000)::integer,
          'montoCentavos', pp.monto_centavos, 'vigenciaUsada', pp.vigencia_usada,
          'faltasInjustificadas', pp.faltas_injustificadas, 'faltasJustificadas', pp.faltas_justificadas,
          'diasProgramados', pp.dias_programados, 'diasTrabajados', pp.dias_trabajados,
          'avisado', pp.avisado
        ) AS datos
        FROM public.presentismo_propuestas pp
        WHERE pp.planilla_id = borrador AND pp.empleado_id = e.id
      ) previa_pp ON true
      CROSS JOIN LATERAL (
        SELECT private.horarios_de_empleado(e.id) AS datos
      ) horarios_empleado
      WHERE actividad.desde <= actividad.hasta AND (empleado IS NULL OR e.id = empleado)
    ), anteriores AS (
      SELECT l.empleado_id, jsonb_agg(jsonb_build_object(
        'descripcion', d.descripcion,
        'importeCentavos', ((CASE WHEN d.tipo = 'DESCUENTO' THEN -d.importe ELSE d.importe END) * 100)::bigint
      ) ORDER BY d.orden, d.id) AS ajustes
      FROM public.lineas_planilla l JOIN public.lineas_conceptos d ON d.linea_planilla_id = l.id
      WHERE l.planilla_id = borrador AND d.tipo IN ('BONIFICACION', 'DESCUENTO')
        AND d.concepto_id IS NULL AND d.etapa IS NULL
        AND (empleado IS NULL OR l.empleado_id = empleado)
      GROUP BY l.empleado_id
    )
    SELECT jsonb_build_object(
      'planillaId', borrador,
      'empleados', (SELECT coalesce(jsonb_agg(datos ORDER BY id), '[]'::jsonb) FROM empleados),
      'anteriores', (SELECT coalesce(jsonb_agg(jsonb_build_object('empleadoId', empleado_id, 'ajustes', ajustes)),
        '[]'::jsonb) FROM anteriores)
    )
  );
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.datos_generacion_planilla(bigint, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.datos_generacion_planilla(bigint, bigint) TO rrhh_app;--> statement-breakpoint

-- UC-46: la propuesta se guarda (o actualiza) con la decisión conservada.
CREATE OR REPLACE FUNCTION private.guardar_generacion_planilla(periodo bigint, lineas jsonb, empleado bigint DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  borrador bigint := private.bloquear_planilla_para_regenerar(periodo, empleado);
BEGIN
  IF empleado IS NOT NULL AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(lineas) l WHERE (l->>'empleado_id')::bigint IS DISTINCT FROM empleado
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUT-FUERA-DE-ALCANCE';
  END IF;
  DELETE FROM public.lineas_planilla
  WHERE planilla_id = borrador AND (empleado IS NULL OR empleado_id = empleado);

  WITH insertadas AS (
    INSERT INTO public.lineas_planilla (
      planilla_id, empleado_id, legajo, nombre_completo, cuit_cuil, cbu, alias_bancario, unidad_negocio_id, unidad_negocio_nombre,
      categoria_id, categoria_nombre, modalidad, categoria_precio_id, importe_unitario,
      forma_pago_id, forma_pago_elegida, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, dias_falta, horas,
      remuneracion_bruta, descuento_faltas, base_calculo, base_relacion_dependencia, base_monotributo,
      total_aportes, total_contribuciones, total_ajustes, neto_relacion_dependencia, monto_monotributo,
      neto_pagar, costo_laboral, estado, alertas
    )
    SELECT borrador, l.empleado_id, l.legajo, l.nombre_completo, l.cuit_cuil, l.cbu, l.alias_bancario,
      l.unidad_negocio_id, l.unidad_negocio_nombre,
      l.categoria_id, l.categoria_nombre, l.modalidad, l.categoria_precio_id, l.importe_unitario,
      l.forma_pago_id, coalesce(l.forma_pago_elegida, false), l.porcentaje_rd, l.porcentaje_mt, l.dias_periodo, l.dias_con_actividad, l.dias_falta, l.horas,
      l.remuneracion_bruta, l.descuento_faltas, l.base_calculo, l.base_relacion_dependencia, l.base_monotributo,
      l.total_aportes, l.total_contribuciones, l.total_ajustes, l.neto_relacion_dependencia, l.monto_monotributo,
      l.neto_pagar, l.costo_laboral, l.estado, l.alertas
    FROM jsonb_populate_recordset(NULL::public.lineas_planilla, lineas) l
    RETURNING id, empleado_id
  )
  INSERT INTO public.lineas_conceptos (
    linea_planilla_id, concepto_id, concepto_valor_id, tipo, descripcion, base, tasa, importe, orden,
    etapa, regla_base, forma, vigencia_usada
  )
  SELECT i.id, d.concepto_id, d.concepto_valor_id, d.tipo, d.descripcion, d.base, d.tasa, d.importe, d.orden,
    d.etapa, d.regla_base, d.forma, d.vigencia_usada
  FROM insertadas i JOIN jsonb_array_elements(lineas) x ON (x->>'empleado_id')::bigint = i.empleado_id
  CROSS JOIN LATERAL jsonb_populate_recordset(NULL::public.lineas_conceptos, x->'detalles') d;

  -- M4.2: propuesta de presentismo por línea (los datos de la decisión que
  -- no se recalculan -decidido_por/en, motivo- se conservan en el UPDATE).
  INSERT INTO public.presentismo_propuestas (
    planilla_id, empleado_id, categoria_id, forma, base, tasa, monto_centavos, vigencia_usada,
    faltas_injustificadas, faltas_justificadas, dias_programados, dias_trabajados,
    importe_centavos, estado, avisado
  )
  SELECT borrador, (l->>'empleado_id')::bigint, (l->>'categoria_id')::bigint,
    (l->'presentismo'->>'forma')::public.tipo_forma_concepto,
    (l->'presentismo'->>'base')::public.tipo_base_concepto,
    CASE WHEN l->'presentismo'->>'tasa' IS NULL THEN NULL
      ELSE ((l->'presentismo'->>'tasa')::numeric / 1000) END,
    (l->'presentismo'->>'montoCentavos')::bigint,
    (l->'presentismo'->>'vigenciaUsada')::date,
    (l->'presentismo'->>'faltasInjustificadas')::smallint,
    (l->'presentismo'->>'faltasJustificadas')::smallint,
    (l->'presentismo'->>'diasProgramados')::smallint,
    (l->'presentismo'->>'diasTrabajados')::smallint,
    (l->'presentismo'->>'importeCentavos')::bigint,
    (l->'presentismo'->>'estado')::public.presentismo_estado,
    coalesce((l->'presentismo'->>'avisado')::boolean, false)
  FROM jsonb_array_elements(lineas) l
  WHERE l->'presentismo'->>'forma' IS NOT NULL
  ON CONFLICT (planilla_id, empleado_id) DO UPDATE SET
    categoria_id = EXCLUDED.categoria_id,
    forma = EXCLUDED.forma, base = EXCLUDED.base,
    tasa = EXCLUDED.tasa, monto_centavos = EXCLUDED.monto_centavos,
    vigencia_usada = EXCLUDED.vigencia_usada,
    faltas_injustificadas = EXCLUDED.faltas_injustificadas,
    faltas_justificadas = EXCLUDED.faltas_justificadas,
    dias_programados = EXCLUDED.dias_programados, dias_trabajados = EXCLUDED.dias_trabajados,
    importe_centavos = EXCLUDED.importe_centavos,
    estado = EXCLUDED.estado, avisado = EXCLUDED.avisado,
    decidido_por = CASE WHEN EXCLUDED.estado = 'PENDIENTE' THEN NULL
      ELSE presentismo_propuestas.decidido_por END,
    decidido_en = CASE WHEN EXCLUDED.estado = 'PENDIENTE' THEN NULL
      ELSE presentismo_propuestas.decidido_en END,
    motivo = CASE WHEN EXCLUDED.estado = 'PENDIENTE' THEN NULL
      ELSE presentismo_propuestas.motivo END;

  UPDATE public.planillas p SET
    generado_por = CASE WHEN empleado IS NULL THEN nullif(current_setting('app.usuario_id', true), '')::uuid ELSE p.generado_por END,
    generado_en = CASE WHEN empleado IS NULL THEN statement_timestamp() ELSE p.generado_en END,
    total_remuneracion_bruta = t.remuneracion, total_descuento_faltas = t.faltas,
    total_aportes = t.aportes, total_contribuciones = t.contribuciones, total_ajustes = t.ajustes,
    total_neto_relacion_dependencia = t.neto_rd, total_monotributo = t.monotributo,
    total_neto_pagar = t.neto, total_costo_laboral = t.costo
  FROM (
    SELECT coalesce(sum(remuneracion_bruta), 0) AS remuneracion, coalesce(sum(descuento_faltas), 0) AS faltas,
      coalesce(sum(total_aportes), 0) AS aportes, coalesce(sum(total_contribuciones), 0) AS contribuciones,
      coalesce(sum(total_ajustes), 0) AS ajustes, coalesce(sum(neto_relacion_dependencia), 0) AS neto_rd,
      coalesce(sum(monto_monotributo), 0) AS monotributo, coalesce(sum(neto_pagar), 0) AS neto,
      coalesce(sum(costo_laboral), 0) AS costo
    FROM public.lineas_planilla WHERE planilla_id = borrador
  ) t WHERE p.id = borrador;

  IF empleado IS NOT NULL THEN
    DELETE FROM private.regeneraciones_por_falta r
    WHERE r.transaccion = pg_current_xact_id_if_assigned() AND r.actor = current_setting('app.usuario_id', true)::uuid
      AND r.periodo_id = periodo AND r.empleado_id = empleado;
  END IF;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_generacion_planilla(bigint, jsonb, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_generacion_planilla(bigint, jsonb, bigint) TO rrhh_app;--> statement-breakpoint

-- La vista de planilla expone la propuesta por línea para la decisión (UC-46).
CREATE OR REPLACE FUNCTION private.consultar_planillas(periodo bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND 'planilla:leer' = ANY(a.permisos)
      AND ('planilla:generar' = ANY(a.permisos) OR 'planilla:devolver' = ANY(a.permisos))
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUT-SIN-PERMISO';
  END IF;

  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'periodoId', pe.id, 'anio', pe.anio, 'mes', pe.mes, 'estado', p.estado,
      'motivoDevolucion', p.motivo_devolucion, 'pagadaEn', p.pagada_en,
      'neto', p.total_neto_pagar, 'netoRd', p.total_neto_relacion_dependencia,
      'monotributo', p.total_monotributo, 'costo', p.total_costo_laboral,
      'planillaId', p.id,
      'empleados', resumen.empleados, 'bloqueadas', resumen.bloqueadas, 'advertencias', resumen.advertencias,
      'presentismosPendientes', resumen.pendientes,
      'lineas', CASE WHEN periodo IS NOT NULL THEN (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', l.id, 'empleadoId', l.empleado_id, 'nombre', l.nombre_completo, 'legajo', l.legajo,
          'unidadId', l.unidad_negocio_id, 'unidad', l.unidad_negocio_nombre,
          'categoria', l.categoria_nombre, 'rd', l.porcentaje_rd, 'mt', l.porcentaje_mt,
          'neto', l.neto_pagar, 'netoRd', l.neto_relacion_dependencia, 'monotributo', l.monto_monotributo,
          'bruta', l.remuneracion_bruta, 'faltas', l.descuento_faltas, 'aportes', l.total_aportes,
          'contribuciones', l.total_contribuciones, 'ajustes', l.total_ajustes, 'costo', l.costo_laboral,
          'estado', l.estado, 'alertas', l.alertas,
          'presentismo', (SELECT jsonb_build_object(
            'estado', pp.estado, 'forma', pp.forma, 'base', pp.base,
            'tasa', CASE WHEN pp.tasa IS NULL THEN NULL ELSE (pp.tasa * 1000)::integer END,
            'montoCentavos', pp.monto_centavos, 'vigenciaUsada', pp.vigencia_usada,
            'faltasInjustificadas', pp.faltas_injustificadas, 'faltasJustificadas', pp.faltas_justificadas,
            'diasProgramados', pp.dias_programados, 'diasTrabajados', pp.dias_trabajados,
            'importeCentavos', pp.importe_centavos, 'avisado', pp.avisado
          ) FROM public.presentismo_propuestas pp
            WHERE pp.planilla_id = l.planilla_id AND pp.empleado_id = l.empleado_id),
          'detalles', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'id', d.id, 'tipo', d.tipo, 'descripcion', d.descripcion, 'importe', d.importe,
            'base', d.base, 'tasa', d.tasa, 'etapa', d.etapa, 'reglaBase', d.regla_base,
            'forma', d.forma, 'vigenciaUsada', d.vigencia_usada, 'orden', d.orden
          ) ORDER BY d.orden, d.id), '[]'::jsonb) FROM public.lineas_conceptos d WHERE d.linea_planilla_id = l.id)
        ) ORDER BY l.nombre_completo, l.id), '[]'::jsonb)
        FROM public.lineas_planilla l WHERE l.planilla_id = p.id
      ) ELSE '[]'::jsonb END
    ) ORDER BY pe.anio DESC, pe.mes DESC), '[]'::jsonb)
    FROM public.periodos_liquidacion pe
    LEFT JOIN public.planillas p ON p.periodo_id = pe.id
    CROSS JOIN LATERAL (
      SELECT count(*) AS empleados, count(*) FILTER (WHERE estado = 'BLOQUEADA') AS bloqueadas,
        count(*) FILTER (WHERE estado = 'ADVERTENCIA') AS advertencias,
        (SELECT count(*) FROM public.presentismo_propuestas pp
          WHERE pp.planilla_id = p.id AND pp.estado = 'PENDIENTE') AS pendientes
      FROM public.lineas_planilla l WHERE l.planilla_id = p.id
    ) resumen
    WHERE periodo IS NULL OR pe.id = periodo
  );
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.consultar_planillas(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.consultar_planillas(bigint) TO rrhh_app;
