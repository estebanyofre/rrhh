-- TK-68 · UC-75 (RN-LIQ-47): calendario por empresa con fecha, nombre y tipo
-- (feriado nacional o día no laborable), como máximo una entrada por fecha
-- en cada empresa. TK-68 · UC-76 (RN-LIQ-48): confirmación por Administración
-- o RRHH de los tramos efectivamente trabajados en un feriado nacional, con
-- motivo y auditoría; el horario previsto no acredita trabajo y no se lee acá.
-- La liquidación del feriado no vive en esta migración: quien liquida consume
-- el calendario con `private.calendario_empresa_en_rango` y los tramos
-- confirmados con las consultas de confirmación.

CREATE TYPE public.calendario_tipo AS ENUM ('FERIADO_NACIONAL', 'DIA_NO_LABORABLE');--> statement-breakpoint

CREATE TABLE public.calendario_empresa (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL,
  "fecha" date NOT NULL,
  "nombre" text NOT NULL,
  "tipo" public.calendario_tipo NOT NULL,
  CONSTRAINT "calendario_empresa_nombre_no_vacio" CHECK (btrim("nombre") <> '')
);--> statement-breakpoint

ALTER TABLE public.calendario_empresa
  ADD CONSTRAINT "calendario_empresa_empresa_fk" FOREIGN KEY ("empresa_id")
    REFERENCES public.empresas("id") ON DELETE CASCADE;--> statement-breakpoint

CREATE UNIQUE INDEX calendario_empresa_fecha_unica
  ON public.calendario_empresa (empresa_id, fecha);--> statement-breakpoint

CREATE TABLE public.feriado_confirmaciones (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL,
  "calendario_id" bigint NOT NULL,
  "motivo" text NOT NULL,
  "confirmado_por" uuid NOT NULL,
  "confirmado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "feriado_confirmaciones_motivo_no_vacio" CHECK (btrim("motivo") <> '')
);--> statement-breakpoint

ALTER TABLE public.feriado_confirmaciones
  ADD CONSTRAINT "feriado_confirmaciones_empleado_fk" FOREIGN KEY ("empleado_id")
    REFERENCES public.empleados("id") ON DELETE CASCADE,
  ADD CONSTRAINT "feriado_confirmaciones_calendario_fk" FOREIGN KEY ("calendario_id")
    REFERENCES public.calendario_empresa("id") ON DELETE CASCADE;--> statement-breakpoint

CREATE UNIQUE INDEX feriado_confirmaciones_empleado_calendario_unico
  ON public.feriado_confirmaciones (empleado_id, calendario_id);--> statement-breakpoint

CREATE TABLE public.feriado_confirmacion_tramos (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "confirmacion_id" bigint NOT NULL,
  "desde" smallint NOT NULL,
  "hasta" smallint NOT NULL,
  CONSTRAINT "feriado_confirmacion_tramos_desde_valido"
    CHECK ("desde" BETWEEN 0 AND 1439),
  CONSTRAINT "feriado_confirmacion_tramos_hasta_valido"
    CHECK ("hasta" BETWEEN 1 AND 1440),
  CONSTRAINT "feriado_confirmacion_tramos_no_vacio"
    CHECK ("desde" <> "hasta"),
  CONSTRAINT "feriado_confirmacion_tramos_padre_fk" FOREIGN KEY ("confirmacion_id")
    REFERENCES public.feriado_confirmaciones("id") ON DELETE CASCADE
);--> statement-breakpoint

CREATE INDEX feriado_confirmacion_tramos_confirmacion_idx
  ON public.feriado_confirmacion_tramos (confirmacion_id, desde);--> statement-breakpoint

-- RN-LIQ-47: cargar un día del calendario de la empresa activa exige el
-- permiso del calendario; la unicidad empresa+fecha impide cargar dos veces
-- la misma fecha, aunque sea con otro tipo.
CREATE FUNCTION private.guardar_calendario_empresa(
  fecha date, nombre text, tipo public.calendario_tipo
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

  IF EXISTS (
    SELECT 1 FROM public.calendario_empresa c
    WHERE c.empresa_id = private.empresa_activa_id() AND c.fecha = guardar_calendario_empresa.fecha
  ) THEN RETURN 'FER-CALENDARIO-DUPLICADO'; END IF;

  BEGIN
    INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo)
    VALUES (private.empresa_activa_id(), fecha, btrim(nombre), tipo);
  EXCEPTION WHEN unique_violation THEN
    RETURN 'FER-CALENDARIO-DUPLICADO';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIQ-47: corregir solo cambia nombre y tipo; la fecha cargada no se mueve.
-- Un feriado que ya tiene confirmaciones no puede pasar a día no laborable.
-- TK-68: la fila del día se bloquea con FOR UPDATE antes de leerla y de
-- revisar confirmaciones, con la misma llave que eliminar y que guardar una
-- confirmación: las tres mutaciones se serializan sobre el día y ninguna
-- confirma sobre un día reclasificado ni reclasifica un día recién confirmado.
CREATE FUNCTION private.corregir_calendario_empresa(
  calendario bigint, nombre text, tipo public.calendario_tipo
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

  SELECT c.* INTO actual FROM public.calendario_empresa c
  WHERE c.id = calendario AND c.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'FER-CALENDARIO-NO-ENCONTRADO'; END IF;

  IF tipo IS DISTINCT FROM actual.tipo AND EXISTS (
    SELECT 1 FROM public.feriado_confirmaciones f WHERE f.calendario_id = calendario
  ) THEN RETURN 'FER-CALENDARIO-CON-CONFIRMACIONES'; END IF;

  UPDATE public.calendario_empresa
  SET nombre = btrim(corregir_calendario_empresa.nombre), tipo = corregir_calendario_empresa.tipo
  WHERE id = calendario;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIQ-47: eliminar un día sin confirmaciones; con confirmaciones queda
-- bloqueado. La fila del día se bloquea con FOR UPDATE antes de revisar
-- confirmaciones (misma llave que corregir y que guardar una confirmación).
CREATE FUNCTION private.eliminar_calendario_empresa(calendario bigint)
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

  PERFORM 1 FROM public.calendario_empresa c
  WHERE c.id = calendario AND c.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'FER-CALENDARIO-NO-ENCONTRADO'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.feriado_confirmaciones f WHERE f.calendario_id = calendario
  ) THEN RETURN 'FER-CALENDARIO-CON-CONFIRMACIONES'; END IF;

  DELETE FROM public.calendario_empresa WHERE id = calendario;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIQ-47: el calendario de la empresa activa en un rango inclusivo, para
-- quien administra feriados.
CREATE FUNCTION private.consultar_calendario_empresa(desde date, hasta date)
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
      'id', c.id, 'fecha', c.fecha, 'nombre', c.nombre, 'tipo', c.tipo
    ) ORDER BY c.fecha, c.id)
    FROM public.calendario_empresa c
    WHERE c.empresa_id = private.empresa_activa_id()
      AND c.fecha BETWEEN desde AND hasta
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-LIQ-48: guardar la confirmación de tramos efectivos de un empleado en un
-- feriado nacional de la empresa activa. Confirmar y corregir es la misma
-- operación: reemplaza los tramos anteriores en una sola transacción. Un
-- arreglo vacío confirma «no trabajó». El empleado debe pertenecer a la
-- empresa activa y estar activo en la fecha del feriado. La fila del día se
-- bloquea con FOR UPDATE antes de leerla (misma llave que corregir y
-- eliminar): una confirmación concurrente con una reclasificación espera y
-- después encuentra el tipo ya cambiado, en vez de confirmar sobre la foto
-- anterior.
--
-- Contrato de tramos (sin pago acá): cada tramo se ancla a la fecha del
-- feriado, pero el que cruza medianoche (hasta <= desde) se reparte entre
-- dos fechas calendario, como en los tramos de horario: [desde, 1440) cae en
-- el feriado y [0, hasta) es trabajo de la fecha siguiente, que no toma el
-- recargo de feriado salvo que también sea feriado nacional. Quien liquida
-- atribuye por segmentos (`private.tramo_segmentos`), nunca el tramo entero
-- a la fecha del feriado.
CREATE FUNCTION private.guardar_confirmacion_feriado(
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
  IF dia.tipo <> 'FERIADO_NACIONAL' THEN RETURN 'FER-CONFIRMACION-TIPO-INVALIDO'; END IF;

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

  -- Validación en dos pasos, sin casts sobre datos sin validar: primero el
  -- tipo JSON y la forma entera acotada (COALESCE pone el ausente/null en '',
  -- que la regex rechaza; sin él, el IF recibía NULL y no entraba, y el cast
  -- posterior explotaba fuera del contrato). Recién con 1 a 9 dígitos el
  -- cast a integer no puede desbordar; después se controla el rango del día.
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

-- RN-LIQ-48: la confirmación guardada de un empleado en un feriado, o NULL si
-- todavía no hay ninguna. `tramos` vacío es la confirmación de que no trabajó.
CREATE FUNCTION private.consultar_confirmacion_feriado(empleado bigint, calendario bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  salida jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'feriados:administrar' = ANY(actor.permisos)
  ) THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'confirmacionId', f.id, 'empleadoId', f.empleado_id, 'calendarioId', f.calendario_id,
    'fecha', c.fecha, 'tipo', c.tipo, 'nombre', c.nombre,
    'motivo', f.motivo, 'confirmadoPor', f.confirmado_por, 'confirmadoEn', f.confirmado_en,
    'tramos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('desde', t.desde, 'hasta', t.hasta) ORDER BY t.desde)
      FROM public.feriado_confirmacion_tramos t WHERE t.confirmacion_id = f.id
    ), '[]'::jsonb)
  ) INTO salida
  FROM public.feriado_confirmaciones f
  JOIN public.calendario_empresa c ON c.id = f.calendario_id
  WHERE f.empleado_id = empleado AND f.calendario_id = calendario
    AND c.empresa_id = private.empresa_activa_id();

  RETURN salida;
END;
$$;--> statement-breakpoint

-- RN-LIQ-48: todas las confirmaciones guardadas de un feriado de la empresa activa.
CREATE FUNCTION private.consultar_confirmaciones_feriado(calendario bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'feriados:administrar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'confirmacionId', f.id, 'empleadoId', f.empleado_id, 'calendarioId', f.calendario_id,
      'fecha', c.fecha, 'tipo', c.tipo, 'nombre', c.nombre,
      'motivo', f.motivo, 'confirmadoPor', f.confirmado_por, 'confirmadoEn', f.confirmado_en,
      'tramos', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('desde', t.desde, 'hasta', t.hasta) ORDER BY t.desde)
        FROM public.feriado_confirmacion_tramos t WHERE t.confirmacion_id = f.id
      ), '[]'::jsonb)
    ) ORDER BY f.empleado_id)
    FROM public.feriado_confirmaciones f
    JOIN public.calendario_empresa c ON c.id = f.calendario_id
    WHERE f.calendario_id = calendario
      AND c.empresa_id = private.empresa_activa_id()
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- TK-68 · contrato de consumo: el calendario de la empresa activa en un rango
-- para quien calcula (horas, planilla). No exige el permiso de feriados: el
-- llamador aporta el suyo y esta función solo resuelve la empresa activa.
CREATE FUNCTION private.calendario_empresa_en_rango(desde date, hasta date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'fecha', c.fecha, 'nombre', c.nombre, 'tipo', c.tipo
    ) ORDER BY c.fecha, c.id)
    FROM public.calendario_empresa c
    WHERE c.empresa_id = private.empresa_activa_id()
      AND desde IS NOT NULL AND hasta IS NOT NULL AND hasta >= desde
      AND c.fecha BETWEEN desde AND hasta
  ), '[]'::jsonb)
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_calendario_empresa(date, text, public.calendario_tipo),
  private.corregir_calendario_empresa(bigint, text, public.calendario_tipo),
  private.eliminar_calendario_empresa(bigint),
  private.consultar_calendario_empresa(date, date),
  private.guardar_confirmacion_feriado(bigint, bigint, jsonb, text),
  private.consultar_confirmacion_feriado(bigint, bigint),
  private.consultar_confirmaciones_feriado(bigint),
  private.calendario_empresa_en_rango(date, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_calendario_empresa(date, text, public.calendario_tipo),
  private.corregir_calendario_empresa(bigint, text, public.calendario_tipo),
  private.eliminar_calendario_empresa(bigint),
  private.consultar_calendario_empresa(date, date),
  private.guardar_confirmacion_feriado(bigint, bigint, jsonb, text),
  private.consultar_confirmacion_feriado(bigint, bigint),
  private.consultar_confirmaciones_feriado(bigint),
  private.calendario_empresa_en_rango(date, date)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.calendario_empresa ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.feriado_confirmaciones ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.feriado_confirmacion_tramos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.calendario_empresa,
  public.feriado_confirmaciones,
  public.feriado_confirmacion_tramos
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-AUD-02: calendario, confirmaciones y cada tramo quedan auditados.
CREATE TRIGGER auditar_calendario_empresa
  AFTER INSERT OR UPDATE OR DELETE ON public.calendario_empresa
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_feriado_confirmaciones
  AFTER INSERT OR UPDATE OR DELETE ON public.feriado_confirmaciones
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_feriado_confirmacion_tramos
  AFTER INSERT OR UPDATE OR DELETE ON public.feriado_confirmacion_tramos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint
