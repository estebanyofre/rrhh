-- TK-67: configuración de horas extra por categoría, con vigencia e historial.
-- Un criterio por categoría y vigencia (diario o mensual, excluyentes) con su
-- umbral en minutos; el divisor es propio de cada categoría de modalidad
-- mensual e independiente del umbral. Sin cálculo ni liquidación acá: el
-- cálculo consume la configuración vigente por fecha (ver las funciones de
-- consumo al final).

CREATE TYPE public.horas_extra_alcance AS ENUM ('DIARIO', 'MENSUAL');--> statement-breakpoint

CREATE TABLE public.categoria_horas_extra (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "categoria_id" bigint NOT NULL,
  "alcance" public.horas_extra_alcance NOT NULL,
  "umbral_minutos" integer NOT NULL,
  "divisor_horas" integer,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  "motivo" text,
  CONSTRAINT "categoria_horas_extra_umbral_valido" CHECK (
    (alcance = 'DIARIO' AND umbral_minutos BETWEEN 0 AND 1440)
    OR (alcance = 'MENSUAL' AND umbral_minutos BETWEEN 0 AND 44640)
  ),
  CONSTRAINT "categoria_horas_extra_divisor_valido"
    CHECK (divisor_horas IS NULL OR divisor_horas > 0),
  CONSTRAINT "categoria_horas_extra_rango_valido"
    CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde)
);--> statement-breakpoint

ALTER TABLE public.categoria_horas_extra
  ADD CONSTRAINT "categoria_horas_extra_categoria_fk" FOREIGN KEY ("categoria_id")
    REFERENCES public.categorias("id") ON DELETE CASCADE;--> statement-breakpoint

CREATE UNIQUE INDEX categoria_horas_extra_una_vigente
  ON public.categoria_horas_extra (categoria_id) WHERE vigente_hasta IS NULL;--> statement-breakpoint

ALTER TABLE public.categoria_horas_extra
  ADD CONSTRAINT categoria_horas_extra_sin_solapamiento
    EXCLUDE USING gist (categoria_id WITH =,
      daterange(vigente_desde, COALESCE(vigente_hasta, 'infinity'::date), '[]') WITH &&);--> statement-breakpoint

CREATE INDEX categoria_horas_extra_categoria_idx
  ON public.categoria_horas_extra (categoria_id, vigente_desde DESC);--> statement-breakpoint

-- TK-67: guardar una configuración cierra la vigente el día previo y abre la
-- nueva en la misma transacción, con bloqueo de la fila abierta. La categoría
-- debe ser de la empresa activa; el divisor sigue a su modalidad (mensual:
-- obligatorio, para derivar el valor hora como básico ÷ divisor; horaria:
-- prohibido, porque su precio ya es por hora).
CREATE FUNCTION private.guardar_hora_extra_categoria(
  categoria bigint, alcance public.horas_extra_alcance, umbral_minutos integer,
  divisor_horas integer, desde date, motivo text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  cat record;
  actual record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('categorias:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT c.* INTO cat FROM public.categorias c
  WHERE c.id = categoria AND c.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN 'CAT-NO-ENCONTRADA'; END IF;

  IF desde IS NULL THEN RETURN 'LIQ-HORAS-EXTRA-VIGENCIA-INVALIDA'; END IF;
  IF alcance NOT IN ('DIARIO', 'MENSUAL') THEN RETURN 'LIQ-HORAS-EXTRA-ALCANCE-INVALIDO'; END IF;
  IF umbral_minutos IS NULL
     OR (alcance = 'DIARIO' AND umbral_minutos NOT BETWEEN 0 AND 1440)
     OR (alcance = 'MENSUAL' AND umbral_minutos NOT BETWEEN 0 AND 44640) THEN
    RETURN 'LIQ-HORAS-EXTRA-VALOR-INVALIDO';
  END IF;
  IF cat.modalidad = 'MENSUAL' AND (divisor_horas IS NULL OR divisor_horas <= 0) THEN
    RETURN 'LIQ-HORAS-EXTRA-VALOR-INVALIDO';
  END IF;
  IF cat.modalidad = 'HORARIA' AND divisor_horas IS NOT NULL THEN
    RETURN 'LIQ-HORAS-EXTRA-VALOR-INVALIDO';
  END IF;
  IF divisor_horas IS NOT NULL AND divisor_horas <= 0 THEN
    RETURN 'LIQ-HORAS-EXTRA-VALOR-INVALIDO';
  END IF;

  BEGIN
    SELECT h.* INTO actual FROM public.categoria_horas_extra h
    WHERE h.categoria_id = categoria AND h.vigente_hasta IS NULL
    FOR UPDATE;
    IF FOUND THEN
      IF desde <= actual.vigente_desde THEN RETURN 'LIQ-HORAS-EXTRA-VIGENCIA-SOLAPADA'; END IF;
      UPDATE public.categoria_horas_extra SET vigente_hasta = desde - 1 WHERE id = actual.id;
    END IF;
    INSERT INTO public.categoria_horas_extra
      (categoria_id, alcance, umbral_minutos, divisor_horas, vigente_desde, motivo)
    VALUES (categoria, alcance, umbral_minutos, divisor_horas, desde,
      NULLIF(btrim(coalesce(motivo, '')), ''));
  EXCEPTION WHEN SQLSTATE '23P01' OR SQLSTATE '23505' THEN
    RETURN 'LIQ-HORAS-EXTRA-VIGENCIA-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- TK-67: el historial de configuraciones de una categoría de la empresa
-- activa, solo para quien administra categorías.
CREATE FUNCTION private.consultar_horas_extra_categoria(categoria bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', h.id, 'categoriaId', h.categoria_id, 'modalidadCategoria', c.modalidad,
      'alcance', h.alcance, 'umbralMinutos', h.umbral_minutos, 'divisorHoras', h.divisor_horas,
      'vigenteDesde', h.vigente_desde, 'vigenteHasta', h.vigente_hasta, 'motivo', h.motivo,
      'activo', h.vigente_hasta IS NULL
    ) ORDER BY h.vigente_desde DESC, h.id DESC)
    FROM public.categoria_horas_extra h
    JOIN public.categorias c ON c.id = h.categoria_id
    WHERE h.categoria_id = categoria AND c.empresa_id = private.empresa_activa_id()
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- TK-67 · Contrato de consumo desde SQL: la configuración vigente en una
-- fecha para una categoría de la empresa activa, o NULL si ninguna vigencia
-- la contiene. Devuelve un objeto con alcance, umbralMinutos, divisorHoras,
-- vigenteDesde y vigenteHasta (más id, categoriaId, modalidadCategoria,
-- motivo y activo). Quien calcula aporta su propio permiso y alcance; esta
-- función solo resuelve la regla vigente, sin calcularla.
CREATE FUNCTION private.hora_extra_categoria_vigente(categoria bigint, fecha date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', h.id, 'categoriaId', h.categoria_id, 'modalidadCategoria', c.modalidad,
    'alcance', h.alcance, 'umbralMinutos', h.umbral_minutos, 'divisorHoras', h.divisor_horas,
    'vigenteDesde', h.vigente_desde, 'vigenteHasta', h.vigente_hasta, 'motivo', h.motivo,
    'activo', h.vigente_hasta IS NULL
  )
  FROM public.categoria_horas_extra h
  JOIN public.categorias c ON c.id = h.categoria_id
  WHERE h.categoria_id = categoria
    AND c.empresa_id = private.empresa_activa_id()
    AND h.vigente_desde <= fecha
    AND (h.vigente_hasta IS NULL OR h.vigente_hasta >= fecha)
  LIMIT 1
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_hora_extra_categoria(bigint, public.horas_extra_alcance,
    integer, integer, date, text),
  private.consultar_horas_extra_categoria(bigint),
  private.hora_extra_categoria_vigente(bigint, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_hora_extra_categoria(bigint, public.horas_extra_alcance,
    integer, integer, date, text),
  private.consultar_horas_extra_categoria(bigint),
  private.hora_extra_categoria_vigente(bigint, date)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.categoria_horas_extra ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.categoria_horas_extra
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-AUD-02: la configuración y sus cierres quedan auditados.
CREATE TRIGGER auditar_categoria_horas_extra
  AFTER INSERT OR UPDATE OR DELETE ON public.categoria_horas_extra
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint
