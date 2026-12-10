-- UC-30: una sola lectura para las vigencias, la actividad y los ajustes.
CREATE FUNCTION private.datos_generacion_planilla(periodo bigint, empleado bigint DEFAULT NULL)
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
    ), tasas AS (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'codigo', c.codigo, 'tipo', c.tipo, 'tasa', (v.tasa * 1000)::integer,
        'desde', v.vigente_desde, 'hasta', v.vigente_hasta,
        'conceptoId', c.id, 'valorId', v.id, 'nombre', c.nombre, 'orden', c.orden
      ) ORDER BY c.orden, c.id, v.vigente_desde), '[]'::jsonb) AS datos
      FROM periodo_actual p JOIN public.conceptos c ON c.empresa_id = p.empresa_id
      JOIN public.conceptos_valores v ON v.concepto_id = c.id
      WHERE v.vigente_desde <= p.fecha_hasta
        AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= p.fecha_desde)
    ), empleados AS (
      SELECT e.id, jsonb_build_object(
        'empleadoId', e.id, 'legajo', e.legajo, 'nombre', concat_ws(', ', e.apellido, e.nombres),
        'cuil', e.cuil, 'cuit', e.cuit, 'cbu', e.cbu, 'aliasBancario', e.alias_bancario,
        'unidadId', u.id, 'unidadNombre', u.nombre,
        'categoriaNombre', c.nombre,
        'diasActividad', actividad.hasta - actividad.desde + 1,
        'diasPeriodo', p.fecha_hasta - p.fecha_desde + 1,
        'datos', jsonb_build_object(
          'periodoDesde', p.fecha_desde, 'periodoHasta', p.fecha_hasta,
          'ingreso', e.fecha_ingreso, 'egreso', e.fecha_egreso,
          'baseDiasMes', p.base_dias_mes, 'diasFalta', faltas.dias,
          'faltasPendientes', faltas.pendientes, 'centesimasHoras', (h.horas * 100)::integer,
          'tieneCuil', e.cuil IS NOT NULL, 'tieneCuit', e.cuit IS NOT NULL,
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
          'precios', precios.datos, 'conceptos', tasas.datos
        )
      ) AS datos
      FROM periodo_actual p
      JOIN public.formas_pago fp ON fp.empresa_id = p.empresa_id
      JOIN public.empleados e ON e.forma_pago_default_id = fp.id
      LEFT JOIN public.lineas_planilla previa ON previa.planilla_id = borrador AND previa.empleado_id = e.id
      CROSS JOIN tasas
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
            FILTER (WHERE t.descuenta_sueldo AND f.estado_justificacion <> 'JUSTIFICADA'), 0) AS dias,
          coalesce(bool_or(f.estado_justificacion = 'PENDIENTE_REVISION'), false) AS pendientes
        FROM public.faltas f JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
        WHERE f.empleado_id = e.id AND f.fecha_desde <= actividad.hasta AND f.fecha_hasta >= actividad.desde
      ) faltas
      WHERE actividad.desde <= actividad.hasta AND (empleado IS NULL OR e.id = empleado)
    ), anteriores AS (
      SELECT l.empleado_id, jsonb_agg(jsonb_build_object(
        'descripcion', d.descripcion,
        'importeCentavos', ((CASE WHEN d.tipo = 'DESCUENTO' THEN -d.importe ELSE d.importe END) * 100)::bigint
      ) ORDER BY d.orden, d.id) AS ajustes
      FROM public.lineas_planilla l JOIN public.lineas_conceptos d ON d.linea_planilla_id = l.id
      WHERE l.planilla_id = borrador AND d.tipo IN ('BONIFICACION', 'DESCUENTO')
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
$$;

REVOKE ALL ON FUNCTION private.datos_generacion_planilla(bigint, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.datos_generacion_planilla(bigint, bigint) TO rrhh_app;
