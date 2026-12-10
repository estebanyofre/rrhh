ALTER TABLE public.lineas_planilla ADD COLUMN forma_pago_elegida boolean NOT NULL DEFAULT false;
ALTER TABLE public.lineas_planilla ADD COLUMN cbu text, ADD COLUMN alias_bancario text;

CREATE FUNCTION private.guardar_generacion_planilla(periodo bigint, lineas jsonb, empleado bigint DEFAULT NULL)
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
      planilla_id, empleado_id, legajo, nombre_completo, cuil, cuit, cbu, alias_bancario, unidad_negocio_id, unidad_negocio_nombre,
      categoria_id, categoria_nombre, modalidad, categoria_precio_id, importe_unitario,
      forma_pago_id, forma_pago_elegida, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, dias_falta, horas,
      remuneracion_bruta, descuento_faltas, base_calculo, base_relacion_dependencia, base_monotributo,
      total_aportes, total_contribuciones, total_ajustes, neto_relacion_dependencia, monto_monotributo,
      neto_pagar, costo_laboral, estado, alertas
    )
    SELECT borrador, l.empleado_id, l.legajo, l.nombre_completo, l.cuil, l.cuit, l.cbu, l.alias_bancario,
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
    linea_planilla_id, concepto_id, concepto_valor_id, tipo, descripcion, base, tasa, importe, orden
  )
  SELECT i.id, d.concepto_id, d.concepto_valor_id, d.tipo, d.descripcion, d.base, d.tasa, d.importe, d.orden
  FROM insertadas i JOIN jsonb_array_elements(lineas) x ON (x->>'empleado_id')::bigint = i.empleado_id
  CROSS JOIN LATERAL jsonb_populate_recordset(NULL::public.lineas_conceptos, x->'detalles') d;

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
$$;

REVOKE ALL ON FUNCTION private.guardar_generacion_planilla(bigint, jsonb, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_generacion_planilla(bigint, jsonb, bigint) TO rrhh_app;
