CREATE FUNCTION private.consultar_planillas(periodo bigint DEFAULT NULL)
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
      'empleados', resumen.empleados, 'bloqueadas', resumen.bloqueadas, 'advertencias', resumen.advertencias,
      'lineas', CASE WHEN periodo IS NOT NULL THEN (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', l.id, 'empleadoId', l.empleado_id, 'nombre', l.nombre_completo, 'legajo', l.legajo,
          'unidadId', l.unidad_negocio_id, 'unidad', l.unidad_negocio_nombre,
          'categoria', l.categoria_nombre, 'rd', l.porcentaje_rd, 'mt', l.porcentaje_mt,
          'neto', l.neto_pagar, 'netoRd', l.neto_relacion_dependencia, 'monotributo', l.monto_monotributo,
          'bruta', l.remuneracion_bruta, 'faltas', l.descuento_faltas, 'aportes', l.total_aportes,
          'contribuciones', l.total_contribuciones, 'ajustes', l.total_ajustes, 'costo', l.costo_laboral,
          'estado', l.estado, 'alertas', l.alertas,
          'detalles', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'id', d.id, 'tipo', d.tipo, 'descripcion', d.descripcion, 'importe', d.importe
          ) ORDER BY d.orden, d.id), '[]'::jsonb) FROM public.lineas_conceptos d WHERE d.linea_planilla_id = l.id)
        ) ORDER BY l.nombre_completo, l.id), '[]'::jsonb)
        FROM public.lineas_planilla l WHERE l.planilla_id = p.id
      ) ELSE '[]'::jsonb END
    ) ORDER BY pe.anio DESC, pe.mes DESC), '[]'::jsonb)
    FROM public.periodos_liquidacion pe
    LEFT JOIN public.planillas p ON p.periodo_id = pe.id
    CROSS JOIN LATERAL (
      SELECT count(*) AS empleados, count(*) FILTER (WHERE estado = 'BLOQUEADA') AS bloqueadas,
        count(*) FILTER (WHERE estado = 'ADVERTENCIA') AS advertencias
      FROM public.lineas_planilla l WHERE l.planilla_id = p.id
    ) resumen
    WHERE periodo IS NULL OR pe.id = periodo
  );
END;
$$;

CREATE FUNCTION private.preparar_periodo_planilla(p_anio integer, p_mes integer)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  empresa bigint;
  inicio date;
  periodo bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo
      AND 'planilla:generar' = ANY(a.permisos)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUT-SIN-PERMISO';
  END IF;
  IF p_anio IS NULL OR p_mes IS NULL OR p_anio NOT BETWEEN 1900 AND 9999 OR p_mes NOT BETWEEN 1 AND 12 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'LIQ-PERIODO-INVALIDO';
  END IF;
  SELECT id INTO STRICT empresa FROM public.empresas ORDER BY id LIMIT 1;
  inicio := make_date(p_anio, p_mes, 1);
  INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
  VALUES (empresa, p_anio, p_mes, inicio, (inicio + interval '1 month - 1 day')::date)
  ON CONFLICT (empresa_id, anio, mes) DO NOTHING;
  SELECT p.id INTO STRICT periodo FROM public.periodos_liquidacion p
  WHERE p.empresa_id = empresa AND p.fecha_desde = inicio;
  RETURN periodo;
END;
$$;

REVOKE ALL ON FUNCTION private.consultar_planillas(bigint), private.preparar_periodo_planilla(integer, integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.consultar_planillas(bigint), private.preparar_periodo_planilla(integer, integer)
  TO rrhh_app;
