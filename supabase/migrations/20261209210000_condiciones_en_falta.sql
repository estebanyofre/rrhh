-- RN-FAL-04/05 (M1.2): la falta guarda las condiciones del tipo al registrarse.
-- Cambiar el tipo después no altera faltas ya registradas (incluidas las que
-- están en revisión); las faltas nuevas toman la configuración vigente.

ALTER TABLE public.faltas ADD COLUMN descuenta_sueldo boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE public.faltas ADD COLUMN exige_certificado boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE public.faltas f SET descuenta_sueldo = t.descuenta_sueldo, exige_certificado = t.exige_certificado
FROM public.tipos_falta t WHERE t.id = f.tipo_falta_id;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION private.registrar_falta(objetivo bigint, tipo bigint, desde date, hasta date)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  tipo_falta record;
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR NOT ('faltas:registrar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF desde IS NULL OR hasta IS NULL OR NOT isfinite(desde) OR NOT isfinite(hasta)
    OR hasta < desde OR desde > hoy THEN RETURN 'FAL-FECHAS-INVALIDAS'; END IF;

  SELECT e.fecha_ingreso, e.fecha_egreso, f.empresa_id INTO empleado
  FROM public.empleados e JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
  WHERE e.id = objetivo FOR SHARE OF e;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  -- El permiso de lectura del legajo propio no amplía el alcance de escritura del jefe.
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u WHERE u.empleado_id = objetivo
      AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  ) THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  IF desde < empleado.fecha_ingreso OR hasta > empleado.fecha_egreso THEN RETURN 'FAL-EMPLEADO-INACTIVO'; END IF;
  SELECT t.descuenta_sueldo, t.exige_certificado INTO tipo_falta
  FROM public.tipos_falta t WHERE t.id = tipo AND t.empresa_id = empleado.empresa_id AND t.activo FOR SHARE;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
  VALUES (objetivo, tipo, desde, hasta, tipo_falta.descuenta_sueldo, tipo_falta.exige_certificado);
  RETURN NULL;
EXCEPTION WHEN exclusion_violation THEN RETURN 'FAL-SOLAPADA';
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION private.falta_propia_para_justificar(objetivo bigint)
RETURNS TABLE ("exigeCertificado" boolean, estado text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT f.exige_certificado, f.estado_justificacion::text
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  CROSS JOIN private.contexto_usuario() actor
  WHERE f.id = objetivo AND e.usuario_id = actor.id AND actor.usuario_activo AND actor.perfil_activo
    AND 'faltas:justificar' = ANY(actor.permisos)
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION private.justificar_falta(objetivo bigint, texto text, ruta text DEFAULT NULL,
  nombre text DEFAULT NULL, mime text DEFAULT NULL, bytes integer DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  falta record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR NOT ('faltas:justificar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  SELECT f.estado_justificacion, f.exige_certificado INTO falta
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE f.id = objetivo AND e.usuario_id = actor.id
  FOR UPDATE OF f FOR SHARE OF e;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  IF falta.estado_justificacion NOT IN ('SIN_JUSTIFICAR', 'RECHAZADA') THEN RETURN 'FAL-TRANSICION-INVALIDA'; END IF;
  IF NULLIF(btrim(texto), '') IS NULL OR (falta.exige_certificado AND ruta IS NULL) THEN
    RETURN 'FAL-JUSTIFICACION-INCOMPLETA';
  END IF;
  IF ruta IS NOT NULL THEN
    IF ruta !~ ('^' || objetivo::text || '/[a-f0-9-]{36}$') OR NULLIF(btrim(nombre), '') IS NULL
      OR mime IS NULL OR mime NOT IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
      OR bytes IS NULL OR bytes NOT BETWEEN 1 AND 10485760
      OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'certificados-faltas' AND o.name = ruta)
    THEN RETURN 'FAL-JUSTIFICACION-INCOMPLETA'; END IF;
    INSERT INTO public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
    VALUES (objetivo, ruta, nombre, mime, bytes, actor.id);
  END IF;
  UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION', justificacion = btrim(texto),
    motivo_rechazo = NULL, revisada_por = NULL, revisada_en = NULL WHERE id = objetivo;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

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
            FILTER (WHERE f.descuenta_sueldo AND f.estado_justificacion <> 'JUSTIFICADA'), 0) AS dias,
          coalesce(bool_or(f.estado_justificacion = 'PENDIENTE_REVISION'), false) AS pendientes
        FROM public.faltas f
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
--> statement-breakpoint

CREATE OR REPLACE VIEW public.v_kpi_faltas WITH (security_invoker = true) AS
SELECT date_trunc('month', f.fecha_desde::timestamp)::date AS mes, eu.unidad_negocio_id, f.tipo_falta_id,
  f.estado_justificacion, count(*) AS faltas, sum(f.fecha_hasta - f.fecha_desde + 1) AS dias,
  count(*) FILTER (WHERE f.estado_justificacion = 'JUSTIFICADA') AS justificadas,
  coalesce(sum(f.fecha_hasta - f.fecha_desde + 1)
    FILTER (WHERE f.descuenta_sueldo AND f.estado_justificacion <> 'JUSTIFICADA'), 0) AS dias_que_descuentan
FROM public.faltas f
JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = f.empleado_id
  AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> f.fecha_desde
WHERE private.puede_leer_indicador('reportes:disciplina', eu.unidad_negocio_id)
GROUP BY 1, 2, 3, 4;
--> statement-breakpoint

GRANT SELECT (descuenta_sueldo) ON public.faltas TO rrhh_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.registrar_falta(bigint, bigint, date, date),
  private.falta_propia_para_justificar(bigint),
  private.justificar_falta(bigint, text, text, text, text, integer),
  private.datos_generacion_planilla(bigint, bigint) TO rrhh_app;
