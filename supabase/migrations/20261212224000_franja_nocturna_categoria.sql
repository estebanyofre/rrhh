-- TK-68 · UC-77 · RN-LIQ-49: configuración de la franja nocturna por
-- categoría, con vigencia e historial. Por defecto rige la franja legal
-- 21:00–06:00 (sin fila cargada no hay configuración y vale esa referencia);
-- una configuración puede extenderla en sentido más favorable (empezar
-- antes de las 21:00 o terminar después de las 06:00), pero nunca reducirla.
-- Sin tasas ni cálculo acá: el cálculo consume la configuración vigente por
-- fecha (ver las funciones de consumo al final). Los extremos van en minutos
-- desde las 00:00, como los tramos de horario.

CREATE TABLE public.categoria_franja_nocturna (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "categoria_id" bigint NOT NULL,
  "desde_minutos" integer NOT NULL,
  "hasta_minutos" integer NOT NULL,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  "motivo" text,
  CONSTRAINT "categoria_franja_nocturna_minutos_validos" CHECK (
    desde_minutos BETWEEN 0 AND 1439 AND hasta_minutos BETWEEN 1 AND 1440
    AND desde_minutos <> hasta_minutos
  ),
  CONSTRAINT "categoria_franja_nocturna_contiene_legal" CHECK (
    (desde_minutos <= 1260 AND (hasta_minutos <= desde_minutos OR hasta_minutos = 1440))
    AND (
      (hasta_minutos <= desde_minutos AND hasta_minutos >= 360)
      OR (hasta_minutos > desde_minutos AND desde_minutos = 0 AND hasta_minutos >= 360)
    )
  ),
  CONSTRAINT "categoria_franja_nocturna_rango_valido"
    CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde)
);--> statement-breakpoint

ALTER TABLE public.categoria_franja_nocturna
  ADD CONSTRAINT "categoria_franja_nocturna_categoria_fk" FOREIGN KEY ("categoria_id")
    REFERENCES public.categorias("id") ON DELETE CASCADE;--> statement-breakpoint

CREATE UNIQUE INDEX categoria_franja_nocturna_una_vigente
  ON public.categoria_franja_nocturna (categoria_id) WHERE vigente_hasta IS NULL;--> statement-breakpoint

ALTER TABLE public.categoria_franja_nocturna
  ADD CONSTRAINT categoria_franja_nocturna_sin_solapamiento
    EXCLUDE USING gist (categoria_id WITH =,
      daterange(vigente_desde, COALESCE(vigente_hasta, 'infinity'::date), '[]') WITH &&);--> statement-breakpoint

CREATE INDEX categoria_franja_nocturna_categoria_idx
  ON public.categoria_franja_nocturna (categoria_id, vigente_desde DESC);--> statement-breakpoint

-- TK-68 · UC-77 · RN-LIQ-49: guardar una configuración cierra la vigente el
-- día previo y abre la nueva en la misma transacción, con bloqueo de la fila
-- abierta. La categoría debe ser de la empresa activa; la franja debe
-- contener la legal completa (21:00–06:00), sin reducirla por ningún extremo.
CREATE FUNCTION private.guardar_franja_nocturna_categoria(
  categoria bigint, desde_minutos integer, hasta_minutos integer,
  desde date, motivo text DEFAULT NULL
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

  IF desde IS NULL THEN RETURN 'LIQ-FRANJA-NOCTURNA-VIGENCIA-INVALIDA'; END IF;
  IF desde_minutos IS NULL OR hasta_minutos IS NULL
     OR desde_minutos NOT BETWEEN 0 AND 1439
     OR hasta_minutos NOT BETWEEN 1 AND 1440
     OR desde_minutos = hasta_minutos THEN
    RETURN 'LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO';
  END IF;
  IF NOT (
    (desde_minutos <= 1260 AND (hasta_minutos <= desde_minutos OR hasta_minutos = 1440))
    AND (
      (hasta_minutos <= desde_minutos AND hasta_minutos >= 360)
      OR (hasta_minutos > desde_minutos AND desde_minutos = 0 AND hasta_minutos >= 360)
    )
  ) THEN
    RETURN 'LIQ-FRANJA-NOCTURNA-REDUCIDA';
  END IF;

  BEGIN
    SELECT h.* INTO actual FROM public.categoria_franja_nocturna h
    WHERE h.categoria_id = categoria AND h.vigente_hasta IS NULL
    FOR UPDATE;
    IF FOUND THEN
      IF desde <= actual.vigente_desde THEN RETURN 'LIQ-FRANJA-NOCTURNA-VIGENCIA-SOLAPADA'; END IF;
      UPDATE public.categoria_franja_nocturna SET vigente_hasta = desde - 1 WHERE id = actual.id;
    END IF;
    INSERT INTO public.categoria_franja_nocturna
      (categoria_id, desde_minutos, hasta_minutos, vigente_desde, motivo)
    VALUES (categoria, desde_minutos, hasta_minutos, desde,
      NULLIF(btrim(coalesce(motivo, '')), ''));
  EXCEPTION WHEN SQLSTATE '23P01' OR SQLSTATE '23505' THEN
    RETURN 'LIQ-FRANJA-NOCTURNA-VIGENCIA-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- TK-68 · UC-77: el historial de franjas nocturnas de una categoría de la
-- empresa activa, solo para quien administra categorías.
CREATE FUNCTION private.consultar_franja_nocturna_categoria(categoria bigint)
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
      'id', h.id, 'categoriaId', h.categoria_id,
      'desdeMinutos', h.desde_minutos, 'hastaMinutos', h.hasta_minutos,
      'vigenteDesde', h.vigente_desde, 'vigenteHasta', h.vigente_hasta, 'motivo', h.motivo,
      'activo', h.vigente_hasta IS NULL
    ) ORDER BY h.vigente_desde DESC, h.id DESC)
    FROM public.categoria_franja_nocturna h
    JOIN public.categorias c ON c.id = h.categoria_id
    WHERE h.categoria_id = categoria AND c.empresa_id = private.empresa_activa_id()
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- TK-68 · UC-77 · RN-LIQ-49 · Contrato de consumo desde SQL: la franja
-- nocturna vigente en una fecha para una categoría de la empresa activa, o
-- NULL si ninguna vigencia la contiene (en ese caso rige la franja legal
-- 21:00–06:00). Devuelve un objeto con desdeMinutos, hastaMinutos,
-- vigenteDesde y vigenteHasta (más id, categoriaId, motivo y activo), listo
-- para la configuración que consume el cálculo de jornada nocturna. Quien
-- calcula aporta su propio permiso y alcance; esta función solo resuelve
-- la regla vigente, sin calcularla.
CREATE FUNCTION private.franja_nocturna_categoria_vigente(categoria bigint, fecha date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', h.id, 'categoriaId', h.categoria_id,
    'desdeMinutos', h.desde_minutos, 'hastaMinutos', h.hasta_minutos,
    'vigenteDesde', h.vigente_desde, 'vigenteHasta', h.vigente_hasta, 'motivo', h.motivo,
    'activo', h.vigente_hasta IS NULL
  )
  FROM public.categoria_franja_nocturna h
  JOIN public.categorias c ON c.id = h.categoria_id
  WHERE h.categoria_id = categoria
    AND c.empresa_id = private.empresa_activa_id()
    AND h.vigente_desde <= fecha
    AND (h.vigente_hasta IS NULL OR h.vigente_hasta >= fecha)
  LIMIT 1
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_franja_nocturna_categoria(bigint, integer, integer,
    date, text),
  private.consultar_franja_nocturna_categoria(bigint),
  private.franja_nocturna_categoria_vigente(bigint, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_franja_nocturna_categoria(bigint, integer, integer,
    date, text),
  private.consultar_franja_nocturna_categoria(bigint),
  private.franja_nocturna_categoria_vigente(bigint, date)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.categoria_franja_nocturna ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.categoria_franja_nocturna
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-AUD-02: la configuración y sus cierres quedan auditados.
CREATE TRIGGER auditar_categoria_franja_nocturna
  AFTER INSERT OR UPDATE OR DELETE ON public.categoria_franja_nocturna
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint
