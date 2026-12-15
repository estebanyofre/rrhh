-- TK-103 · Pago de feriados nacionales y días no laborables (RN-LIQ-51 a
-- RN-LIQ-55, UC-101 y UC-102, ADR 0034):
--  * tabla `porcentajes_dias_especiales`: porcentaje por empresa, caso y
--    vigencia en milésimas (100 % = 100000, rango 0..200000), mismo patrón
--    que `recargos_horas` (UC-43): una sola vigente abierta por empresa y
--    caso, siembra inicial al crear la empresa y al migrar las existentes.
--  * `calendario_empresa.paga_si_no_trabaja`: la modalidad horaria cobra las
--    horas programadas de un día no laborable no trabajado solo con la marca;
--    el check la limita al tipo DIA_NO_LABORABLE.
--  * UC-76 extendido: `guardar_confirmacion_feriado` acepta también días no
--    laborables (la confirmación MCP de TK-89 delega en ella y no cambia).
--  * UC-102: `importar_dias_calendario` inserta en una transacción solo los
--    días que no existen (lo seleccionan el caso de uso y su previsualización).
--  * La planilla consume `datos_dias_especiales_generacion` (espejo de
--    `datos_horas_extra_generacion` de TK-67) y congela el detalle por caso
--    como conceptos fijos de etapa BRUTO, sin duplicar al recalcular.
--  * Las funciones MCP del calendario (TK-89) se recrean con la marca de
--    pago: misma operación, un parámetro y una columna de salida más.

CREATE TYPE public.dia_especial_caso AS ENUM (
  'FERIADO_TRABAJADO', 'FERIADO_NO_TRABAJADO',
  'NO_LABORABLE_TRABAJADO', 'NO_LABORABLE_NO_TRABAJADO'
);--> statement-breakpoint

CREATE TABLE public.porcentajes_dias_especiales (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL,
  "caso" public.dia_especial_caso NOT NULL,
  "tasa_milesimas" integer NOT NULL,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  "motivo" text,
  CONSTRAINT "porcentajes_dias_especiales_tasa_valida"
    CHECK ("tasa_milesimas" >= 0 AND "tasa_milesimas" <= 200000),
  CONSTRAINT "porcentajes_dias_especiales_rango_valido"
    CHECK ("vigente_hasta" IS NULL OR "vigente_hasta" >= "vigente_desde")
);--> statement-breakpoint

ALTER TABLE public.porcentajes_dias_especiales
  ADD CONSTRAINT "porcentajes_dias_especiales_empresa_fk" FOREIGN KEY ("empresa_id")
    REFERENCES public.empresas("id") ON DELETE CASCADE;--> statement-breakpoint

CREATE UNIQUE INDEX porcentajes_dias_especiales_unico_vigente
  ON public.porcentajes_dias_especiales (empresa_id, caso) WHERE vigente_hasta IS NULL;--> statement-breakpoint

CREATE INDEX porcentajes_dias_especiales_empresa_idx
  ON public.porcentajes_dias_especiales (empresa_id, caso, vigente_desde);--> statement-breakpoint

-- RN-LIQ-51 (UC-101): guardar un porcentaje cierra el vigente el día previo y
-- abre el nuevo en la misma transacción, con bloqueo por empresa y caso;
-- mismo patrón que `guardar_recargo_horas` (UC-43).
CREATE FUNCTION private.guardar_porcentaje_dia_especial(
  empresa bigint, caso public.dia_especial_caso, milesimas integer, desde date, motivo_op text
)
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

  IF milesimas IS NULL OR milesimas NOT BETWEEN 0 AND 200000 THEN
    RETURN 'FER-PAGO-PORCENTAJE-INVALIDO';
  END IF;
  IF desde IS NULL THEN RETURN 'FER-PAGO-VIGENCIA-INVALIDA'; END IF;
  IF caso IS NULL THEN RETURN 'FER-PAGO-CASO-INVALIDO'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = empresa) THEN
    RETURN 'ORG-EMPRESA-NO-ENCONTRADA';
  END IF;

  SELECT id, vigente_desde INTO previo FROM public.porcentajes_dias_especiales
    WHERE empresa_id = empresa AND porcentajes_dias_especiales.caso = guardar_porcentaje_dia_especial.caso
      AND vigente_hasta IS NULL
    FOR UPDATE;
  IF FOUND THEN
    IF desde <= previo.vigente_desde THEN RETURN 'FER-PAGO-VIGENCIA-SOLAPADA'; END IF;
    UPDATE public.porcentajes_dias_especiales SET vigente_hasta = desde - 1 WHERE id = previo.id;
  END IF;

  BEGIN
    INSERT INTO public.porcentajes_dias_especiales (empresa_id, caso, tasa_milesimas, vigente_desde, motivo)
      VALUES (empresa, caso, milesimas, desde,
        NULLIF(btrim(coalesce(motivo_op, '')), ''));
  EXCEPTION WHEN SQLSTATE '23P01' OR SQLSTATE '23505' THEN
    RETURN 'FER-PAGO-VIGENCIA-SOLAPADA';
  WHEN others THEN
    RETURN 'FER-PAGO-PORCENTAJE-INVALIDO';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIQ-51: el historial de porcentajes de una empresa, solo para quien los
-- administra; sin el permiso devuelve vacío, como los demás listados privados.
CREATE FUNCTION private.porcentajes_dias_especiales(empresa bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'conceptos:administrar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'empresaId', p.empresa_id, 'caso', p.caso, 'milesimas', p.tasa_milesimas,
      'vigenteDesde', p.vigente_desde, 'vigenteHasta', p.vigente_hasta, 'motivo', p.motivo
    ) ORDER BY p.caso, p.vigente_desde DESC, p.id DESC)
    FROM public.porcentajes_dias_especiales p
    WHERE p.empresa_id = empresa
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-LIQ-51: valores iniciales (mismo criterio que los recargos: a validar
-- por el contador). Rigen desde 2020-01-01 porque el porcentaje se resuelve
-- en la fecha del día especial, también para períodos anteriores al alta.
CREATE FUNCTION private.inicializar_porcentajes_dias_especiales()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.porcentajes_dias_especiales (empresa_id, caso, tasa_milesimas, vigente_desde, motivo)
  VALUES
    (NEW.id, 'FERIADO_TRABAJADO', 100000, DATE '2020-01-01', 'Valor inicial a validar por el contador'),
    (NEW.id, 'FERIADO_NO_TRABAJADO', 100000, DATE '2020-01-01', 'Valor inicial a validar por el contador'),
    (NEW.id, 'NO_LABORABLE_TRABAJADO', 0, DATE '2020-01-01', 'Valor inicial a validar por el contador'),
    (NEW.id, 'NO_LABORABLE_NO_TRABAJADO', 100000, DATE '2020-01-01', 'Valor inicial a validar por el contador');
  RETURN NEW;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.inicializar_porcentajes_dias_especiales()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

CREATE TRIGGER inicializar_porcentajes_dias_especiales
  AFTER INSERT ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION private.inicializar_porcentajes_dias_especiales();--> statement-breakpoint

-- Siembra para las empresas ya existentes, sin pisar una configuración cargada.
INSERT INTO public.porcentajes_dias_especiales (empresa_id, caso, tasa_milesimas, vigente_desde, motivo)
SELECT e.id, inicial.caso, inicial.tasa, DATE '2020-01-01', 'Valor inicial a validar por el contador'
FROM public.empresas e
CROSS JOIN (VALUES
  ('FERIADO_TRABAJADO'::public.dia_especial_caso, 100000),
  ('FERIADO_NO_TRABAJADO'::public.dia_especial_caso, 100000),
  ('NO_LABORABLE_TRABAJADO'::public.dia_especial_caso, 0),
  ('NO_LABORABLE_NO_TRABAJADO'::public.dia_especial_caso, 100000)
) AS inicial(caso, tasa)
WHERE NOT EXISTS (
  SELECT 1 FROM public.porcentajes_dias_especiales p
  WHERE p.empresa_id = e.id AND p.caso = inicial.caso
);--> statement-breakpoint

-- RN-LIQ-54: la marca de pago del día no laborable. Por defecto no paga; el
-- check impide marcarla en un feriado nacional aunque se escriba la tabla.
ALTER TABLE public.calendario_empresa
  ADD COLUMN "paga_si_no_trabaja" boolean NOT NULL DEFAULT false;--> statement-breakpoint

ALTER TABLE public.calendario_empresa
  ADD CONSTRAINT "calendario_empresa_paga_solo_no_laborable"
    CHECK (NOT "paga_si_no_trabaja" OR "tipo" = 'DIA_NO_LABORABLE');--> statement-breakpoint

-- RN-LIQ-47/54 (UC-75 extendido): cargar un día acepta la marca de pago; la
-- sobrecarga de tres argumentos conserva el comportamiento anterior (sin
-- marca) para los llamadores ya desplegados.
CREATE FUNCTION private.guardar_calendario_empresa(
  fecha date, nombre text, tipo public.calendario_tipo, paga_si_no_trabaja boolean
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('feriados:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF fecha IS NULL THEN RETURN 'FER-CALENDARIO-FECHA-INVALIDA'; END IF;
  IF tipo IS NULL THEN RETURN 'FER-CALENDARIO-TIPO-INVALIDO'; END IF;
  IF nombre IS NULL OR btrim(nombre) = '' THEN RETURN 'FER-CALENDARIO-NOMBRE-REQUERIDO'; END IF;
  IF coalesce(paga_si_no_trabaja, false) AND tipo <> 'DIA_NO_LABORABLE' THEN
    RETURN 'FER-CALENDARIO-PAGA-INVALIDA';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.calendario_empresa c
    WHERE c.empresa_id = private.empresa_activa_id() AND c.fecha = guardar_calendario_empresa.fecha
  ) THEN RETURN 'FER-CALENDARIO-DUPLICADO'; END IF;

  BEGIN
    INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo, paga_si_no_trabaja)
    VALUES (private.empresa_activa_id(), fecha, btrim(nombre), tipo, coalesce(paga_si_no_trabaja, false));
  EXCEPTION WHEN unique_violation THEN
    RETURN 'FER-CALENDARIO-DUPLICADO';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION private.guardar_calendario_empresa(
  fecha date, nombre text, tipo public.calendario_tipo
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN private.guardar_calendario_empresa(fecha, nombre, tipo, false);
END;
$$;--> statement-breakpoint

-- RN-LIQ-47/54: corregir cambia nombre, tipo y marca; la fecha no se mueve y
-- un día con confirmaciones no puede cambiar de tipo (misma llave FOR UPDATE).
CREATE FUNCTION private.corregir_calendario_empresa(
  calendario bigint, nombre text, tipo public.calendario_tipo, paga_si_no_trabaja boolean
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  actual record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('feriados:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF nombre IS NULL OR btrim(nombre) = '' THEN RETURN 'FER-CALENDARIO-NOMBRE-REQUERIDO'; END IF;
  IF tipo IS NULL THEN RETURN 'FER-CALENDARIO-TIPO-INVALIDO'; END IF;
  IF coalesce(paga_si_no_trabaja, false) AND tipo <> 'DIA_NO_LABORABLE' THEN
    RETURN 'FER-CALENDARIO-PAGA-INVALIDA';
  END IF;

  SELECT c.* INTO actual FROM public.calendario_empresa c
  WHERE c.id = calendario AND c.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'FER-CALENDARIO-NO-ENCONTRADO'; END IF;

  IF tipo IS DISTINCT FROM actual.tipo AND EXISTS (
    SELECT 1 FROM public.feriado_confirmaciones f WHERE f.calendario_id = calendario
  ) THEN RETURN 'FER-CALENDARIO-CON-CONFIRMACIONES'; END IF;

  UPDATE public.calendario_empresa
  SET nombre = btrim(corregir_calendario_empresa.nombre), tipo = corregir_calendario_empresa.tipo,
      paga_si_no_trabaja = coalesce(corregir_calendario_empresa.paga_si_no_trabaja, false)
  WHERE id = calendario;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- Compatibilidad: la corrección de tres argumentos conserva la marca vigente
-- (y la apaga al pasar a feriado nacional, como exige el check).
CREATE OR REPLACE FUNCTION private.corregir_calendario_empresa(
  calendario bigint, nombre text, tipo public.calendario_tipo
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_paga boolean;
BEGIN
  SELECT c.paga_si_no_trabaja INTO v_paga
  FROM public.calendario_empresa c
  WHERE c.id = calendario AND c.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN v_paga := false; END IF;
  RETURN private.corregir_calendario_empresa(
    calendario, nombre, tipo,
    CASE WHEN tipo = 'DIA_NO_LABORABLE' THEN coalesce(v_paga, false) ELSE false END);
END;
$$;--> statement-breakpoint

-- RN-LIQ-47/54: el calendario visible incluye la marca de pago.
CREATE OR REPLACE FUNCTION private.consultar_calendario_empresa(desde date, hasta date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'feriados:administrar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;
  IF desde IS NULL OR hasta IS NULL OR hasta < desde THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'fecha', c.fecha, 'nombre', c.nombre, 'tipo', c.tipo,
      'pagaSiNoTrabaja', c.paga_si_no_trabaja
    ) ORDER BY c.fecha, c.id)
    FROM public.calendario_empresa c
    WHERE c.empresa_id = private.empresa_activa_id()
      AND c.fecha BETWEEN desde AND hasta
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-LIQ-48 extendido (TK-103): la confirmación de tramos rige también para
-- días no laborables. Solo cambia la guarda de tipo de TK-68; el resto del
-- contrato (bloqueo del día, empleado activo en la fecha, validación de
-- tramos sin solapes y reemplazo atómico) se conserva.
CREATE OR REPLACE FUNCTION private.guardar_confirmacion_feriado(
  empleado bigint, calendario bigint, tramos jsonb, motivo text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  dia record;
  legajo record;
  tramo record;
  solapados boolean;
  id_confirmacion bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('feriados:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT c.* INTO dia FROM public.calendario_empresa c
  WHERE c.id = calendario AND c.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'FER-CALENDARIO-NO-ENCONTRADO'; END IF;

  SELECT e.* INTO legajo FROM public.empleados e
  WHERE e.id = empleado AND e.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  IF legajo.fecha_ingreso > dia.fecha
     OR (legajo.fecha_egreso IS NOT NULL AND legajo.fecha_egreso < dia.fecha) THEN
    RETURN 'FER-CONFIRMACION-EMPLEADO-INACTIVO';
  END IF;

  IF motivo IS NULL OR btrim(motivo) = '' THEN RETURN 'FER-CONFIRMACION-MOTIVO-REQUERIDO'; END IF;
  IF tramos IS NULL OR jsonb_typeof(tramos) <> 'array' THEN
    RETURN 'FER-CONFIRMACION-TRAMO-INVALIDO';
  END IF;

  FOR tramo IN
    SELECT elem FROM jsonb_array_elements(tramos) AS elem
  LOOP
    IF jsonb_typeof(tramo.elem) <> 'object'
       OR jsonb_typeof(tramo.elem->'desde') IS DISTINCT FROM 'number'
       OR jsonb_typeof(tramo.elem->'hasta') IS DISTINCT FROM 'number'
       OR COALESCE(tramo.elem->>'desde', '') !~ '^-?[0-9]{1,9}$'
       OR COALESCE(tramo.elem->>'hasta', '') !~ '^-?[0-9]{1,9}$' THEN
      RETURN 'FER-CONFIRMACION-TRAMO-INVALIDO';
    END IF;
    IF (tramo.elem->>'desde')::integer NOT BETWEEN 0 AND 1439
       OR (tramo.elem->>'hasta')::integer NOT BETWEEN 1 AND 1440
       OR (tramo.elem->>'desde')::integer = (tramo.elem->>'hasta')::integer THEN
      RETURN 'FER-CONFIRMACION-TRAMO-INVALIDO';
    END IF;
  END LOOP;

  WITH entradas AS (
    SELECT (elem->>'desde')::integer AS d, (elem->>'hasta')::integer AS h,
      row_number() OVER () AS n
    FROM jsonb_array_elements(tramos) AS elem
  ), segmentos AS (
    SELECT e.n, s.inicio, s.fin
    FROM entradas e
    CROSS JOIN LATERAL private.tramo_segmentos(e.d, e.h) AS s
  )
  SELECT EXISTS (
    SELECT 1 FROM segmentos a JOIN segmentos b ON a.n < b.n
      AND a.inicio < b.fin AND b.inicio < a.fin
  ) INTO solapados;
  IF solapados THEN RETURN 'FER-CONFIRMACION-TRAMO-SOLAPADO'; END IF;

  INSERT INTO public.feriado_confirmaciones (empleado_id, calendario_id, motivo, confirmado_por, confirmado_en)
  VALUES (empleado, calendario, btrim(motivo), actor.id, now())
  ON CONFLICT (empleado_id, calendario_id) DO UPDATE
    SET motivo = EXCLUDED.motivo,
        confirmado_por = EXCLUDED.confirmado_por,
        confirmado_en = EXCLUDED.confirmado_en
  RETURNING id INTO id_confirmacion;

  DELETE FROM public.feriado_confirmacion_tramos WHERE confirmacion_id = id_confirmacion;
  INSERT INTO public.feriado_confirmacion_tramos (confirmacion_id, desde, hasta)
  SELECT id_confirmacion, (elem->>'desde')::smallint, (elem->>'hasta')::smallint
  FROM jsonb_array_elements(tramos) AS elem
  ORDER BY (elem->>'desde')::integer;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- TK-103 · contrato de consumo: el calendario de la empresa activa en un
-- rango para quien calcula (horas, planilla), ahora con la marca de pago.
CREATE OR REPLACE FUNCTION private.calendario_empresa_en_rango(desde date, hasta date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'fecha', c.fecha, 'nombre', c.nombre, 'tipo', c.tipo,
      'pagaSiNoTrabaja', c.paga_si_no_trabaja
    ) ORDER BY c.fecha, c.id)
    FROM public.calendario_empresa c
    WHERE c.empresa_id = private.empresa_activa_id()
      AND desde IS NOT NULL AND hasta IS NOT NULL AND hasta >= desde
      AND c.fecha BETWEEN desde AND hasta
  ), '[]'::jsonb)
$$;--> statement-breakpoint

-- TK-103 · UC-102: importar los días seleccionados que no existen, en una
-- sola transacción (el INSERT ... ON CONFLICT DO NOTHING saltea los ya
-- cargados aunque se confirmen dos veces). Devueltos y auditados por el
-- trigger del calendario, fila a fila.
CREATE FUNCTION private.importar_dias_calendario(dias jsonb)
RETURNS TABLE (error text, insertados bigint)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  fila record;
  total bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('feriados:administrar' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT 'AUT-SIN-PERMISO'::text, 0::bigint;
    RETURN;
  END IF;
  IF dias IS NULL OR jsonb_typeof(dias) <> 'array' THEN
    RETURN QUERY SELECT 'FER-IMPORTACION-NO-DISPONIBLE'::text, 0::bigint;
    RETURN;
  END IF;

  FOR fila IN SELECT elem FROM jsonb_array_elements(dias) AS elem LOOP
    IF jsonb_typeof(fila.elem) <> 'object'
       OR COALESCE(fila.elem->>'fecha', '') !~ '^\d{4}-\d{2}-\d{2}$'
       OR btrim(COALESCE(fila.elem->>'nombre', '')) = ''
       OR NOT (COALESCE(fila.elem->>'tipo', '') IN ('FERIADO_NACIONAL', 'DIA_NO_LABORABLE')) THEN
      RETURN QUERY SELECT 'FER-CALENDARIO-TIPO-INVALIDO'::text, 0::bigint;
      RETURN;
    END IF;
    BEGIN
      PERFORM (fila.elem->>'fecha')::date;
    EXCEPTION WHEN others THEN
      RETURN QUERY SELECT 'FER-CALENDARIO-FECHA-INVALIDA'::text, 0::bigint;
      RETURN;
    END;
  END LOOP;

  INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo, paga_si_no_trabaja)
  SELECT private.empresa_activa_id(),
         (elem->>'fecha')::date,
         btrim(elem->>'nombre'),
         (elem->>'tipo')::public.calendario_tipo,
         coalesce((elem->>'pagaSiNoTrabaja')::boolean, false)
    AND (elem->>'tipo') = 'DIA_NO_LABORABLE'
  FROM jsonb_array_elements(dias) AS elem
  ON CONFLICT (empresa_id, fecha) DO NOTHING;
  GET DIAGNOSTICS total = ROW_COUNT;

  RETURN QUERY SELECT NULL::text, total;
END;
$$;--> statement-breakpoint

-- TK-103: datos de días especiales para generar la planilla del período, por
-- empleado activo (espejo de `datos_horas_extra_generacion` de TK-67): los
-- días del calendario de la empresa del período dentro de su actividad con
-- su confirmación (null = sin confirmar, tramos = trabajado), la modalidad,
-- el precio de categoría y el divisor de horas extra vigentes al primer día
-- de actividad, más todos los porcentajes de la empresa. Solo para quien
-- genera; sin permiso devuelve vacío.
CREATE FUNCTION private.datos_dias_especiales_generacion(periodo bigint)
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
    RETURN jsonb_build_object('empleados', '[]'::jsonb, 'porcentajes', '[]'::jsonb);
  END IF;

  WITH periodo_actual AS (
    SELECT p.* FROM public.periodos_liquidacion p WHERE p.id = periodo
  ), empleados AS (
    SELECT e.id, jsonb_build_object(
      'empleadoId', e.id,
      'modalidad', c.modalidad,
      'precioCentavos', (
        SELECT (p.importe * 100)::bigint
        FROM public.categoria_precios p
        WHERE p.categoria_id = c.id
          AND p.vigente_desde <= actividad.desde
          AND (p.vigente_hasta IS NULL OR p.vigente_hasta >= actividad.desde)
        LIMIT 1),
      'divisorHoras', (
        SELECT h.divisor_horas
        FROM public.categoria_horas_extra h
        WHERE h.categoria_id = c.id
          AND h.vigente_desde <= actividad.desde
          AND (h.vigente_hasta IS NULL OR h.vigente_hasta >= actividad.desde)
        LIMIT 1),
      'dias', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'calendarioId', cal.id, 'fecha', cal.fecha, 'nombre', cal.nombre,
          'tipo', cal.tipo, 'pagaSiNoTrabaja', cal.paga_si_no_trabaja,
          'confirmacion', CASE WHEN f.id IS NULL THEN NULL
            ELSE jsonb_build_object('tramos', COALESCE((
              SELECT jsonb_agg(jsonb_build_object('desde', t.desde, 'hasta', t.hasta)
                ORDER BY t.desde)
              FROM public.feriado_confirmacion_tramos t
              WHERE t.confirmacion_id = f.id
            ), '[]'::jsonb)) END
        ) ORDER BY cal.fecha, cal.id)
        FROM public.calendario_empresa cal
        LEFT JOIN public.feriado_confirmaciones f
          ON f.calendario_id = cal.id AND f.empleado_id = e.id
        WHERE cal.empresa_id = p.empresa_id
          AND cal.fecha BETWEEN actividad.desde AND actividad.hasta),
        '[]'::jsonb)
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
    'porcentajes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'caso', x.caso, 'milesimas', x.tasa_milesimas,
        'vigenteDesde', x.vigente_desde, 'vigenteHasta', x.vigente_hasta
      ) ORDER BY x.caso, x.vigente_desde)
      FROM public.porcentajes_dias_especiales x, periodo_actual p
      WHERE x.empresa_id = p.empresa_id),
      '[]'::jsonb)
  ) INTO resultado;
  RETURN resultado;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_porcentaje_dia_especial(bigint, public.dia_especial_caso, integer, date, text),
  private.porcentajes_dias_especiales(bigint),
  private.guardar_calendario_empresa(date, text, public.calendario_tipo, boolean),
  private.corregir_calendario_empresa(bigint, text, public.calendario_tipo, boolean),
  private.importar_dias_calendario(jsonb),
  private.datos_dias_especiales_generacion(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_porcentaje_dia_especial(bigint, public.dia_especial_caso, integer, date, text),
  private.porcentajes_dias_especiales(bigint),
  private.guardar_calendario_empresa(date, text, public.calendario_tipo, boolean),
  private.corregir_calendario_empresa(bigint, text, public.calendario_tipo, boolean),
  private.importar_dias_calendario(jsonb),
  private.datos_dias_especiales_generacion(bigint)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.porcentajes_dias_especiales ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.porcentajes_dias_especiales
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-AUD-02: los porcentajes y sus cierres quedan auditados.
CREATE TRIGGER auditar_porcentajes_dias_especiales
  AFTER INSERT OR UPDATE OR DELETE ON public.porcentajes_dias_especiales
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- TK-103 · MCP del calendario (TK-89): las tres escrituras aceptan y devuelven
-- la marca de pago junto al día. Se recrean con DROP porque cambia la tabla
-- de retorno de guardar/corregir y la de eliminar; la operación, el reclamo
-- de idempotencia y la auditoría son los mismos.
DROP FUNCTION IF EXISTS private.guardar_dia_calendario_mcp(
  bigint, text, text, uuid, date, text, public.calendario_tipo);--> statement-breakpoint

CREATE FUNCTION private.guardar_dia_calendario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_fecha date,
  p_nombre text,
  p_tipo public.calendario_tipo,
  p_paga_si_no_trabaja boolean
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  fecha date,
  nombre text,
  tipo text,
  paga_si_no_trabaja boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'guardar_dia_calendario';
  v_error text;
  v_conexion record;
  v_operacion_id bigint;
  v_existente record;
  v_dia record;
  v_auditado boolean;
BEGIN
  IF coalesce(p_clave, '') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$' THEN
    RETURN QUERY SELECT 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  IF coalesce(p_huella, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN QUERY SELECT 'MCP-HUELLA-INVALIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  IF p_correlacion IS NULL
     OR p_correlacion = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RETURN QUERY SELECT 'MCP-CORRELACION-INVALIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO private.conexion_mcp_operaciones
      (conexion_id, operacion, clave_idempotencia, usuario_id, empresa_id,
       huella_payload, correlacion_id)
    VALUES
      (p_conexion, c_operacion, p_clave, v_conexion.usuario_id,
       v_conexion.empresa_id, p_huella, p_correlacion)
    RETURNING conexion_mcp_operaciones.id INTO v_operacion_id;
  EXCEPTION WHEN unique_violation THEN
    SELECT o.* INTO v_existente
    FROM private.conexion_mcp_operaciones AS o
    WHERE o.conexion_id = p_conexion
      AND o.operacion = c_operacion
      AND o.clave_idempotencia = p_clave;
    IF NOT FOUND
       OR v_existente.huella_payload IS DISTINCT FROM p_huella
       OR v_existente.usuario_id IS DISTINCT FROM v_conexion.usuario_id
       OR v_existente.empresa_id IS DISTINCT FROM v_conexion.empresa_id
       OR v_existente.resultado_id IS NULL
       OR v_existente.resultado IS NULL THEN
      RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
      RETURN;
    END IF;
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_existente.resultado_id, true,
      (v_existente.resultado->>'fecha')::date,
      v_existente.resultado->>'nombre',
      v_existente.resultado->>'tipo',
      coalesce((v_existente.resultado->>'pagaSiNoTrabaja')::boolean, false);
    RETURN;
  END;

  v_error := private.guardar_calendario_empresa(
    p_fecha, p_nombre, p_tipo, coalesce(p_paga_si_no_trabaja, false));
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT c.id, c.fecha, c.nombre, c.tipo::text AS tipo_texto, c.paga_si_no_trabaja
    INTO v_dia
  FROM public.calendario_empresa AS c
  WHERE c.empresa_id = v_conexion.empresa_id
    AND c.fecha = p_fecha;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  UPDATE private.conexion_mcp_operaciones AS o
     SET resultado_id = v_dia.id,
         resultado = pg_catalog.jsonb_build_object(
           'id', v_dia.id, 'fecha', v_dia.fecha,
           'nombre', v_dia.nombre, 'tipo', v_dia.tipo_texto,
           'pagaSiNoTrabaja', v_dia.paga_si_no_trabaja),
         actualizado_en = pg_catalog.statement_timestamp()
   WHERE o.id = v_operacion_id;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_dia.id, false,
    v_dia.fecha, v_dia.nombre, v_dia.tipo_texto, v_dia.paga_si_no_trabaja;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_dia_calendario_mcp(
    bigint, text, text, uuid, date, text, public.calendario_tipo, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_dia_calendario_mcp(
    bigint, text, text, uuid, date, text, public.calendario_tipo, boolean)
  TO rrhh_app;--> statement-breakpoint

DROP FUNCTION IF EXISTS private.corregir_dia_calendario_mcp(
  bigint, text, text, uuid, bigint, text, public.calendario_tipo);--> statement-breakpoint

CREATE FUNCTION private.corregir_dia_calendario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_id bigint,
  p_nombre text,
  p_tipo public.calendario_tipo,
  p_paga_si_no_trabaja boolean
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  fecha date,
  nombre text,
  tipo text,
  paga_si_no_trabaja boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'corregir_dia_calendario';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_dia record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'fecha')::date,
      v_reclamo.resultado->>'nombre',
      v_reclamo.resultado->>'tipo',
      coalesce((v_reclamo.resultado->>'pagaSiNoTrabaja')::boolean, false);
    RETURN;
  END IF;

  v_error := private.corregir_calendario_empresa(
    p_id, p_nombre, p_tipo, coalesce(p_paga_si_no_trabaja, false));
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT c.id, c.fecha, c.nombre, c.tipo::text AS tipo_texto, c.paga_si_no_trabaja
    INTO v_dia
  FROM public.calendario_empresa AS c
  WHERE c.id = p_id AND c.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_dia.id,
       pg_catalog.jsonb_build_object(
         'id', v_dia.id, 'fecha', v_dia.fecha,
         'nombre', v_dia.nombre, 'tipo', v_dia.tipo_texto,
         'pagaSiNoTrabaja', v_dia.paga_si_no_trabaja)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_dia.id, false,
    v_dia.fecha, v_dia.nombre, v_dia.tipo_texto, v_dia.paga_si_no_trabaja;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.corregir_dia_calendario_mcp(
    bigint, text, text, uuid, bigint, text, public.calendario_tipo, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.corregir_dia_calendario_mcp(
    bigint, text, text, uuid, bigint, text, public.calendario_tipo, boolean)
  TO rrhh_app;--> statement-breakpoint

DROP FUNCTION IF EXISTS private.eliminar_dia_calendario_mcp(
  bigint, text, text, uuid, bigint);--> statement-breakpoint

CREATE FUNCTION private.eliminar_dia_calendario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_id bigint
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  fecha date,
  nombre text,
  tipo text,
  eliminado boolean,
  paga_si_no_trabaja boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'eliminar_dia_calendario';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_snapshot record;
  v_hay_snapshot boolean;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text, false, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'fecha')::date,
      v_reclamo.resultado->>'nombre',
      v_reclamo.resultado->>'tipo',
      (v_reclamo.resultado->>'eliminado')::boolean,
      coalesce((v_reclamo.resultado->>'pagaSiNoTrabaja')::boolean, false);
    RETURN;
  END IF;

  SELECT c.id, c.fecha, c.nombre, c.tipo::text AS tipo_texto, c.paga_si_no_trabaja
    INTO v_snapshot
  FROM public.calendario_empresa AS c
  WHERE c.id = p_id AND c.empresa_id = v_conexion.empresa_id;
  v_hay_snapshot := FOUND;

  v_error := private.eliminar_calendario_empresa(p_id);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;
  IF NOT v_hay_snapshot THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_snapshot.id,
       pg_catalog.jsonb_build_object(
         'id', v_snapshot.id, 'fecha', v_snapshot.fecha,
         'nombre', v_snapshot.nombre, 'tipo', v_snapshot.tipo_texto,
         'eliminado', true, 'pagaSiNoTrabaja', v_snapshot.paga_si_no_trabaja)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_snapshot.id, false,
    v_snapshot.fecha, v_snapshot.nombre, v_snapshot.tipo_texto, true,
    v_snapshot.paga_si_no_trabaja;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.eliminar_dia_calendario_mcp(
    bigint, text, text, uuid, bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.eliminar_dia_calendario_mcp(
    bigint, text, text, uuid, bigint)
  TO rrhh_app;--> statement-breakpoint

-- TK-103 (ronda 2) · UC-76 confirmación masiva: el día puntual del calendario
-- de la empresa activa (con su marca de pago) y las fechas activas de un
-- legajo de la empresa activa, para armar la jornada programada sin excepción
-- del día en la aplicación. Solo para quien administra feriados.
CREATE FUNCTION private.dia_calendario_por_id(calendario bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'feriados:administrar' = ANY(actor.permisos)
  ) THEN RETURN NULL; END IF;

  RETURN (
    SELECT jsonb_build_object(
      'id', c.id, 'fecha', c.fecha, 'nombre', c.nombre, 'tipo', c.tipo,
      'pagaSiNoTrabaja', c.paga_si_no_trabaja
    )
    FROM public.calendario_empresa c
    WHERE c.id = calendario AND c.empresa_id = private.empresa_activa_id()
  );
END;
$$;--> statement-breakpoint

CREATE FUNCTION private.fechas_activas_empleado(empleado bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN EXISTS (
      SELECT 1 FROM public.empleados e
      WHERE e.id = empleado AND e.empresa_id = private.empresa_activa_id()
    ) THEN (
      SELECT jsonb_build_object(
        'fechaIngreso', e.fecha_ingreso, 'fechaEgreso', e.fecha_egreso)
      FROM public.empleados e WHERE e.id = empleado
    ) END
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.dia_calendario_por_id(bigint),
  private.fechas_activas_empleado(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.dia_calendario_por_id(bigint),
  private.fechas_activas_empleado(bigint)
  TO rrhh_app;--> statement-breakpoint
