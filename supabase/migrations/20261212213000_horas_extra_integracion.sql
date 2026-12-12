-- TK-67: integración de las horas extra con Horas trabajadas y Planilla.
-- Después de 20261212212000 (configuración por categoría): la lectura del
-- período expone la categoría, el precio mensual y la configuración vigente
-- al primer día de actividad, y la generación consume una función propia
-- (datos_horas_extra_generacion) en vez de reemplazar las funciones
-- compartidas de generación, que otro trabajo del mismo ticket redefine
-- después. El detalle congelado viaja como línea de concepto en etapa
-- BRUTO, así que la vista, el Excel y el recibo existentes lo muestran sin
-- cambios.

-- TK-67: datos_horas_periodo suma categoriaId, precioMensualCentavos y la
-- configuración de horas extra vigente al primer día de actividad del
-- período (greatest(desde, ingreso)), vía el contrato de consumo de 212000.
CREATE OR REPLACE FUNCTION private.datos_horas_periodo(anio int, mes int)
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
    'categoriaId', cat.id,
    'modalidad', cat.modalidad,
    'precioHoraCentavos', CASE WHEN cat.modalidad = 'HORARIA' THEN
      (SELECT (p.importe * 100)::bigint FROM public.categoria_precios p
        JOIN public.empleado_categorias ec ON ec.categoria_id = p.categoria_id
        WHERE ec.empleado_id = e.id AND p.vigente_hasta IS NULL LIMIT 1)
      ELSE NULL END,
    'precioMensualCentavos', CASE WHEN cat.modalidad = 'MENSUAL' THEN
      (SELECT (p.importe * 100)::bigint FROM public.categoria_precios p
        JOIN public.empleado_categorias ec ON ec.categoria_id = p.categoria_id
        WHERE ec.empleado_id = e.id AND p.vigente_hasta IS NULL LIMIT 1)
      ELSE NULL END,
    'horasExtraConfiguracion', CASE WHEN cat.id IS NULL THEN NULL
      ELSE private.hora_extra_categoria_vigente(cat.id, greatest(fecha.desde, e.fecha_ingreso))
      END,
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
$$;--> statement-breakpoint

-- TK-67: datos de horas extra para generar la planilla del período, por
-- empleado activo: la configuración vigente al primer día de actividad
-- (actividad.desde, igual que la categoría y el precio), los adicionales
-- y las vacaciones aprobadas del rango de actividad, y la carga
-- confirmada; más los recargos vigentes de la empresa del período. Solo
-- para quien genera; sin permiso devuelve vacío.
CREATE FUNCTION private.datos_horas_extra_generacion(periodo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  resultado jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'planilla:generar' = ANY(actor.permisos)
  ) THEN
    RETURN jsonb_build_object('empleados', '[]'::jsonb, 'recargos', '[]'::jsonb);
  END IF;

  WITH periodo_actual AS (
    SELECT p.* FROM public.periodos_liquidacion p WHERE p.id = periodo
  ), empleados AS (
    SELECT e.id, jsonb_build_object(
      'empleadoId', e.id,
      -- Misma resolución que private.hora_extra_categoria_vigente, acotada
      -- por la categoría del período (c ya viene de la empresa del período):
      -- la generación no depende de la empresa activa de la sesión.
      'configuracion', (SELECT jsonb_build_object(
          'id', h.id, 'categoriaId', h.categoria_id, 'modalidadCategoria', c.modalidad,
          'alcance', h.alcance, 'umbralMinutos', h.umbral_minutos, 'divisorHoras', h.divisor_horas,
          'vigenteDesde', h.vigente_desde, 'vigenteHasta', h.vigente_hasta, 'motivo', h.motivo,
          'activo', h.vigente_hasta IS NULL)
        FROM public.categoria_horas_extra h
        WHERE h.categoria_id = c.id
          AND h.vigente_desde <= actividad.desde
          AND (h.vigente_hasta IS NULL OR h.vigente_hasta >= actividad.desde)
        LIMIT 1),
      'adicionales', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('fecha', ha.fecha, 'minutos', ha.minutos,
          'tramo', CASE WHEN ha.tramo_desde IS NULL THEN NULL
            ELSE jsonb_build_object('desde', ha.tramo_desde, 'hasta', ha.tramo_hasta) END)
          ORDER BY ha.fecha, ha.id)
        FROM public.horas_adicionales ha
        WHERE ha.empleado_id = e.id AND ha.fecha BETWEEN actividad.desde AND actividad.hasta),
        '[]'::jsonb),
      'vacaciones', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('fechaDesde', s.fecha_desde, 'fechaHasta', s.fecha_hasta)
          ORDER BY s.fecha_desde)
        FROM public.solicitudes_vacaciones s
        WHERE s.empleado_id = e.id AND s.estado = 'APROBADA'
          AND s.fecha_desde <= actividad.hasta AND s.fecha_hasta >= actividad.desde),
        '[]'::jsonb),
      'carga', (SELECT jsonb_build_object('horas', h.horas, 'origen', h.origen)
        FROM public.cargas_horarias h
        WHERE h.empleado_id = e.id AND h.periodo_id = p.id)
    ) AS datos
    FROM periodo_actual p
    JOIN public.formas_pago fp ON fp.empresa_id = p.empresa_id
    JOIN public.empleados e ON e.forma_pago_default_id = fp.id
    CROSS JOIN LATERAL (
      SELECT greatest(p.fecha_desde, e.fecha_ingreso) AS desde,
             least(p.fecha_hasta, COALESCE(e.fecha_egreso, p.fecha_hasta)) AS hasta
    ) actividad
    LEFT JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
      AND daterange(ec.vigente_desde, ec.vigente_hasta, '[]') @> actividad.desde
    LEFT JOIN public.categorias c ON c.id = ec.categoria_id AND c.empresa_id = p.empresa_id
    WHERE actividad.desde <= actividad.hasta
  )
  SELECT jsonb_build_object(
    'empleados', (SELECT coalesce(jsonb_agg(datos ORDER BY id), '[]'::jsonb) FROM empleados),
    'recargos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('tipo', r.tipo, 'milesimas', r.tasa_milesimas) ORDER BY r.tipo)
      FROM public.recargos_horas r, periodo_actual p
      WHERE r.empresa_id = p.empresa_id AND r.vigente_hasta IS NULL),
      '[]'::jsonb)
  ) INTO resultado;
  RETURN resultado;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.datos_horas_extra_generacion(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.datos_horas_extra_generacion(bigint) TO rrhh_app;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.datos_horas_periodo(int, int)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.datos_horas_periodo(int, int) TO rrhh_app;--> statement-breakpoint
