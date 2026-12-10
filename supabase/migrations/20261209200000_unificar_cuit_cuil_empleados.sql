-- CUIT y CUIL son el mismo número de 11 dígitos para una persona empleada (ADR 0010).
-- Se conserva un solo campo `cuit_cuil` en el legajo y en el snapshot de la línea;
-- el CUIT de la empresa no cambia. Si una fila vieja traía ambos, prevalece el CUIL.

UPDATE public.empleados SET cuil = cuit WHERE cuil IS NULL AND cuit IS NOT NULL;
ALTER TABLE public.empleados RENAME COLUMN cuil TO cuit_cuil;
ALTER TABLE public.empleados DROP COLUMN cuit;
DROP INDEX public.empleados_cuil_unico;
CREATE UNIQUE INDEX empleados_cuit_cuil_unico ON public.empleados USING btree (cuit_cuil);
ALTER TABLE public.empleados RENAME CONSTRAINT empleados_cuil_formato TO empleados_cuit_cuil_formato;

UPDATE public.lineas_planilla SET cuil = cuit WHERE cuil IS NULL AND cuit IS NOT NULL;
ALTER TABLE public.lineas_planilla RENAME COLUMN cuil TO cuit_cuil;
ALTER TABLE public.lineas_planilla DROP COLUMN cuit;

CREATE OR REPLACE FUNCTION private.registrar_empleado(
  empresa bigint, unidad bigint, categoria bigint, forma_pago bigint,
  documento text, nombres_legajo text, apellido_legajo text, ingreso date, opcionales jsonb
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  alta record;
  restriccion text;
BEGIN
  SELECT * INTO alta FROM private.registrar_empleado(
    empresa, unidad, categoria, forma_pago, documento, nombres_legajo, apellido_legajo, ingreso
  );
  IF alta.error IS NOT NULL THEN
    RETURN QUERY SELECT NULL::bigint, alta.error;
    RETURN;
  END IF;

  IF opcionales <> '{}'::jsonb THEN
    UPDATE public.empleados e
    SET cuit_cuil = opcionales->>'cuitCuil',
        fecha_nacimiento = (opcionales->>'fechaNacimiento')::date,
        calle = opcionales->>'calle',
        numero = opcionales->>'numero',
        piso_departamento = opcionales->>'pisoDepartamento',
        localidad = opcionales->>'localidad',
        provincia = opcionales->>'provincia',
        codigo_postal = opcionales->>'codigoPostal',
        telefono = opcionales->>'telefono',
        email = opcionales->>'email',
        banco = opcionales->>'banco',
        cbu = opcionales->>'cbu',
        alias_bancario = opcionales->>'aliasBancario',
        observaciones = opcionales->>'observaciones'
    WHERE e.id = alta.id;
  END IF;
  RETURN QUERY SELECT alta.id, NULL::text;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
    IF restriccion = 'empleados_cuit_cuil_unico' THEN
      RETURN QUERY SELECT NULL::bigint, 'EMP-CUIT-CUIL-DUPLICADO'::text;
    ELSE
      RAISE;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date, jsonb)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date, jsonb)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.editar_datos_empleado(objetivo bigint, cambios jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actual public.empleados%ROWTYPE;
  nuevo public.empleados%ROWTYPE;
  restriccion text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT e.* INTO actual FROM public.empleados e
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  nuevo := jsonb_populate_record(actual, cambios);
  UPDATE public.empleados e SET
    nombres = nuevo.nombres, apellido = nuevo.apellido, dni = nuevo.dni,
    cuit_cuil = nuevo.cuit_cuil, fecha_nacimiento = nuevo.fecha_nacimiento,
    calle = nuevo.calle, numero = nuevo.numero, piso_departamento = nuevo.piso_departamento,
    localidad = nuevo.localidad, provincia = nuevo.provincia, codigo_postal = nuevo.codigo_postal,
    telefono = nuevo.telefono, email = nuevo.email, banco = nuevo.banco, cbu = nuevo.cbu,
    alias_bancario = nuevo.alias_bancario, observaciones = nuevo.observaciones
  WHERE e.id = objetivo;
  RETURN NULL;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
    IF restriccion = 'empleados_dni_unico' THEN RETURN 'EMP-DNI-DUPLICADO'; END IF;
    IF restriccion = 'empleados_cuit_cuil_unico' THEN RETURN 'EMP-CUIT-CUIL-DUPLICADO'; END IF;
    RAISE;
END;
$$;

REVOKE ALL ON FUNCTION private.editar_datos_empleado(bigint, jsonb) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.editar_datos_empleado(bigint, jsonb) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.datos_editables_empleado(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'nombres', e.nombres, 'apellido', e.apellido, 'dni', e.dni,
    'cuitCuil', e.cuit_cuil, 'fechaNacimiento', e.fecha_nacimiento,
    'calle', e.calle, 'numero', e.numero, 'pisoDepartamento', e.piso_departamento,
    'localidad', e.localidad, 'provincia', e.provincia, 'codigoPostal', e.codigo_postal,
    'telefono', e.telefono, 'email', e.email, 'banco', e.banco, 'cbu', e.cbu,
    'aliasBancario', e.alias_bancario, 'observaciones', e.observaciones
  )
  FROM public.empleados e
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() actor
      WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
    )
$$;

REVOKE ALL ON FUNCTION private.datos_editables_empleado(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.datos_editables_empleado(bigint) TO rrhh_app;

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

CREATE OR REPLACE FUNCTION private.datos_inicio(periodo date, unidad bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH actor AS (
    SELECT a.* FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND a.perfil <> 'EMPLEADO'
  ), fechas AS (
    SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy,
      (periodo + interval '1 month - 1 day')::date AS fin
  ), unidades AS (
    SELECT u.id, u.nombre FROM public.unidades_negocio u CROSS JOIN actor a
    WHERE a.perfil <> 'JEFE_UNIDAD' OR u.id::text = ANY(a.unidades)
  ), asignaciones AS (
    SELECT eu.*, u.nombre AS unidad FROM public.empleado_unidad_negocio eu
    JOIN unidades u ON u.id = eu.unidad_negocio_id CROSS JOIN actor a
    WHERE (unidad IS NULL OR u.id = unidad)
      AND a.permisos && ARRAY['personal:leer','faltas:revisar','vacaciones:aprobar','vacaciones:leer','vacaciones:administrar']
  ), personal AS (
    SELECT e.*, eu.unidad_negocio_id, eu.unidad, eu.vigente_desde, eu.vigente_hasta
    FROM public.empleados e JOIN asignaciones eu ON eu.empleado_id = e.id
  ), meses AS (
    SELECT m::date AS inicio, (m + interval '1 month - 1 day')::date AS fin
    FROM generate_series(periodo::timestamp - interval '11 months', periodo::timestamp, interval '1 month') m
  ), serie AS (
    SELECT m.inicio AS mes,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_ingreso <= m.fin AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= m.fin)
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> m.fin) AS activos,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_ingreso BETWEEN m.inicio AND m.fin
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> e.fecha_ingreso) AS altas,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_egreso BETWEEN m.inicio AND m.fin
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> e.fecha_egreso) AS bajas
    FROM meses m LEFT JOIN personal e ON e.fecha_ingreso <= m.fin AND coalesce(e.fecha_egreso, m.fin) >= m.inicio
    CROSS JOIN actor a WHERE 'personal:leer' = ANY(a.permisos)
    GROUP BY m.inicio
  ), activos AS (
    SELECT e.unidad_negocio_id AS id, e.unidad AS nombre, count(*) AS cantidad
    FROM personal e CROSS JOIN fechas f CROSS JOIN actor a
    WHERE 'personal:leer' = ANY(a.permisos) AND e.fecha_ingreso <= f.fin AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= f.fin)
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> f.fin
    GROUP BY e.unidad_negocio_id, e.unidad
  ), personal_hoy AS (
    SELECT e.* FROM personal e CROSS JOIN fechas f
    WHERE e.fecha_ingreso <= f.hoy AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= f.hoy)
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> f.hoy
  ), planilla AS (
    SELECT pe.id, p.estado,
      (SELECT count(*) FROM public.lineas_planilla l WHERE l.planilla_id = p.id AND l.estado = 'BLOQUEADA'
        AND (unidad IS NULL OR l.unidad_negocio_id = unidad)) AS bloqueadas
    FROM public.periodos_liquidacion pe LEFT JOIN public.planillas p ON p.periodo_id = pe.id
    CROSS JOIN actor a
    WHERE pe.fecha_desde = periodo AND a.permisos && ARRAY['planilla:generar','planilla:pagar']
    ORDER BY pe.id LIMIT 1
  ), eventos AS (
    SELECT 'VACACIONES' AS tipo, s.fecha_desde AS fecha, concat_ws(' ', e.nombres, e.apellido) AS nombre
    FROM public.solicitudes_vacaciones s JOIN personal e ON e.id = s.empleado_id
    CROSS JOIN fechas f CROSS JOIN actor a
    WHERE a.permisos && ARRAY['vacaciones:leer','vacaciones:aprobar']
      AND s.estado = 'APROBADA' AND s.fecha_desde BETWEEN f.hoy AND f.hoy + 14
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> s.fecha_desde
    UNION ALL
    SELECT ef.tipo, actual.fecha, concat_ws(' ', e.nombres, e.apellido)
    FROM personal_hoy e CROSS JOIN fechas f CROSS JOIN actor a
    CROSS JOIN LATERAL (VALUES ('CUMPLEAÑOS', e.fecha_nacimiento), ('ANIVERSARIO', e.fecha_ingreso)) ef(tipo, origen)
    CROSS JOIN LATERAL (
      SELECT date_trunc('month', f.hoy::timestamp)::date
        + (least(extract(day FROM ef.origen)::integer,
          extract(day FROM date_trunc('month', f.hoy::timestamp) + interval '1 month - 1 day')::integer) - 1) AS fecha
    ) actual
    WHERE 'personal:leer' = ANY(a.permisos) AND extract(month FROM ef.origen) = extract(month FROM f.hoy)
      AND actual.fecha >= f.hoy AND (ef.tipo <> 'ANIVERSARIO' OR extract(year FROM ef.origen) < extract(year FROM f.hoy))
  )
  SELECT jsonb_build_object(
    'unidades', coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY nombre) FROM unidades u), '[]'::jsonb),
    'serie', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY mes) FROM serie s), '[]'::jsonb),
    'distribucion', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY nombre) FROM activos d), '[]'::jsonb),
    'umbral', (SELECT umbral_grupo_kpi FROM public.empresas ORDER BY id LIMIT 1),
    'planilla', (SELECT to_jsonb(p) FROM planilla p),
    'faltasPendientes', CASE WHEN 'faltas:revisar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM public.faltas f JOIN personal_hoy e ON e.id = f.empleado_id
      WHERE f.estado_justificacion = 'PENDIENTE_REVISION' AND f.fecha_desde <= fechas.fin AND f.fecha_hasta >= periodo
    ) END,
    'vacacionesPendientes', CASE WHEN 'vacaciones:aprobar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM public.solicitudes_vacaciones s JOIN personal_hoy e ON e.id = s.empleado_id WHERE s.estado = 'SOLICITADA'
    ) END,
    'pagoIncompleto', coalesce((SELECT jsonb_agg(e.id ORDER BY e.id) FROM personal_hoy e
      WHERE 'personal:escribir' = ANY(a.permisos)
        AND (nullif(btrim(e.cbu), '') IS NULL AND nullif(btrim(e.alias_bancario), '') IS NULL
          OR EXISTS (SELECT 1 FROM public.formas_pago fp WHERE fp.id = e.forma_pago_default_id
            AND ((fp.porcentaje_rd > 0 OR fp.porcentaje_mt > 0) AND e.cuit_cuil IS NULL)))), '[]'::jsonb),
    'saldosPendientes', CASE WHEN 'vacaciones:administrar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM personal_hoy e WHERE e.fecha_ingreso < make_date(extract(year FROM fechas.hoy)::integer, 1, 1)
      AND NOT EXISTS (SELECT 1 FROM public.vacaciones_saldos s WHERE s.empleado_id = e.id
        AND s.anio_periodo = extract(year FROM fechas.hoy)::integer - 1)
    ) END,
    'proximos', coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY fecha, nombre)
      FROM (SELECT * FROM eventos ORDER BY fecha, nombre LIMIT 15) v), '[]'::jsonb)
  )
  FROM actor a CROSS JOIN fechas
  WHERE unidad IS NULL OR a.perfil = 'JEFE_UNIDAD' AND unidad::text = ANY(a.unidades)
    OR a.perfil <> 'JEFE_UNIDAD' AND EXISTS (SELECT 1 FROM unidades u WHERE u.id = unidad);
$$;

REVOKE ALL ON FUNCTION private.datos_inicio(date, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.datos_inicio(date, bigint) TO rrhh_app;
