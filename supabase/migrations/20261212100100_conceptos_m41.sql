-- TK-26 · M4.1 (RN-LIQ-33 a RN-LIQ-37): alcance, etapa, base, forma y orden
-- de los conceptos; asignaciones por empleado o categoría; congelado de la
-- regla en la línea pagada; auditoría.

CREATE TYPE public.tipo_alcance_concepto AS ENUM ('EMPLEADO', 'CATEGORIA');
CREATE TYPE public.tipo_etapa_concepto AS ENUM ('BRUTO', 'NETO');
CREATE TYPE public.tipo_base_concepto AS ENUM ('BRUTO_SIN_FALTAS', 'BRUTO_CON_FALTAS', 'SALARIO_BASICO');
CREATE TYPE public.tipo_forma_concepto AS ENUM ('FIJO', 'PORCENTAJE');--> statement-breakpoint

-- El alcance queda documentado en el catálogo; para APORTE/CONTRIBUCION no
-- tiene efecto (conservan su semántica RD-only de RN-LIQ-14).
ALTER TABLE public.conceptos
  ADD COLUMN alcance public.tipo_alcance_concepto NOT NULL DEFAULT 'CATEGORIA';--> statement-breakpoint

-- Cada vigencia de concepto configurable define etapa, base, forma y orden
-- (RN-LIQ-34). En los aportes y contribuciones existentes quedan nulos.
ALTER TABLE public.conceptos_valores
  ADD COLUMN etapa public.tipo_etapa_concepto,
  ADD COLUMN base public.tipo_base_concepto,
  ADD COLUMN forma public.tipo_forma_concepto,
  ADD COLUMN monto_centavos bigint,
  ADD COLUMN orden_aplicacion smallint;--> statement-breakpoint

ALTER TABLE public.conceptos_valores
  ADD CONSTRAINT conceptos_valores_forma_coherente CHECK (
    (forma IS NULL AND monto_centavos IS NULL)
    OR (forma = 'FIJO' AND monto_centavos IS NOT NULL AND monto_centavos > 0)
    OR (forma = 'PORCENTAJE' AND monto_centavos IS NULL)
  );--> statement-breakpoint

-- La etapa, la base y la forma solo existen para bonificaciones y descuentos.
CREATE FUNCTION private.conceptos_valores_m41_coherente()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  tipo_padre public.tipo_concepto;
BEGIN
  SELECT c.tipo INTO tipo_padre FROM public.conceptos c WHERE c.id = NEW.concepto_id;
  IF (NEW.etapa IS NOT NULL OR NEW.base IS NOT NULL OR NEW.forma IS NOT NULL
      OR NEW.orden_aplicacion IS NOT NULL OR NEW.monto_centavos IS NOT NULL)
     AND tipo_padre NOT IN ('BONIFICACION', 'DESCUENTO') THEN
    RAISE EXCEPTION 'Solo un concepto configurable lleva etapa, base y forma' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER conceptos_valores_m41_coherente
BEFORE INSERT OR UPDATE ON public.conceptos_valores
FOR EACH ROW EXECUTE FUNCTION private.conceptos_valores_m41_coherente();--> statement-breakpoint

REVOKE ALL ON FUNCTION private.conceptos_valores_m41_coherente()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-LIQ-33: la asignación es por empleado o por categoría, nunca ambas, y
-- rige por vigencia sin solapamientos para cada alcance.
CREATE TABLE public.conceptos_asignaciones (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "concepto_id" bigint NOT NULL,
  "empleado_id" bigint,
  "categoria_id" bigint,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  CONSTRAINT "conceptos_asignaciones_alcance_unico"
    CHECK ((empleado_id IS NULL) <> (categoria_id IS NULL)),
  CONSTRAINT "conceptos_asignaciones_rango_valido"
    CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde)
);--> statement-breakpoint

ALTER TABLE public.conceptos_asignaciones
  ADD CONSTRAINT "conceptos_asignaciones_concepto_fk" FOREIGN KEY ("concepto_id")
    REFERENCES public.conceptos("id") ON DELETE CASCADE,
  ADD CONSTRAINT "conceptos_asignaciones_empleado_fk" FOREIGN KEY ("empleado_id")
    REFERENCES public.empleados("id") ON DELETE CASCADE,
  ADD CONSTRAINT "conceptos_asignaciones_categoria_fk" FOREIGN KEY ("categoria_id")
    REFERENCES public.categorias("id") ON DELETE CASCADE;--> statement-breakpoint

ALTER TABLE public.conceptos_asignaciones
  ADD CONSTRAINT conceptos_asignaciones_empleado_solape
    EXCLUDE USING gist (concepto_id WITH =, empleado_id WITH =,
      daterange(vigente_desde, COALESCE(vigente_hasta, 'infinity'::date), '[]') WITH &&)
    WHERE (empleado_id IS NOT NULL),
  ADD CONSTRAINT conceptos_asignaciones_categoria_solape
    EXCLUDE USING gist (concepto_id WITH =, categoria_id WITH =,
      daterange(vigente_desde, COALESCE(vigente_hasta, 'infinity'::date), '[]') WITH &&)
    WHERE (categoria_id IS NOT NULL);--> statement-breakpoint

-- RN-LIQ-37: la línea pagada congela etapa, base, forma y vigencia usadas.
ALTER TABLE public.lineas_conceptos
  ADD COLUMN etapa public.tipo_etapa_concepto,
  ADD COLUMN regla_base public.tipo_base_concepto,
  ADD COLUMN forma public.tipo_forma_concepto,
  ADD COLUMN vigencia_usada date;--> statement-breakpoint

-- Los ajustes manuales (sin concepto) no congelan regla; los conceptos por
-- etapa congelan la regla completa. Los aportes no llevan etapa. Los aportes
-- y contribuciones conservan su par base/tasa obligatorio; las bonificaciones
-- y descuentos pueden llevar la base resuelta y la tasa de su forma.
ALTER TABLE public.lineas_conceptos
  DROP CONSTRAINT lineas_conceptos_tipo_concepto,
  DROP CONSTRAINT lineas_conceptos_tipo_calculo,
  ADD CONSTRAINT lineas_conceptos_congelado_coherente CHECK (
    etapa IS NULL OR (regla_base IS NOT NULL AND forma IS NOT NULL AND vigencia_usada IS NOT NULL)
  ),
  ADD CONSTRAINT lineas_conceptos_configurable_congelado CHECK (
    tipo NOT IN ('BONIFICACION', 'DESCUENTO') OR concepto_id IS NULL OR etapa IS NOT NULL
  ),
  ADD CONSTRAINT lineas_conceptos_tipo_calculo CHECK (
    tipo NOT IN ('APORTE', 'CONTRIBUCION') OR (base IS NOT NULL AND tasa IS NOT NULL)
  );--> statement-breakpoint

-- RN-AUD-02: el catálogo configurable queda auditado.
CREATE TRIGGER auditar_conceptos
  AFTER INSERT OR UPDATE OR DELETE ON public.conceptos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_conceptos_valores
  AFTER INSERT OR UPDATE OR DELETE ON public.conceptos_valores
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_conceptos_asignaciones
  AFTER INSERT OR UPDATE OR DELETE ON public.conceptos_asignaciones
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

ALTER TABLE public.conceptos_asignaciones ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.conceptos_asignaciones FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- UC-28 · RN-LIQ-33/34: alta del concepto con su primera vigencia, validando
-- por campo con los códigos estables de docs/02.
CREATE FUNCTION private.guardar_concepto(
  empresa bigint, codigo text, nombre text, tipo public.tipo_concepto,
  alcance public.tipo_alcance_concepto, orden smallint,
  etapa public.tipo_etapa_concepto, base public.tipo_base_concepto,
  forma public.tipo_forma_concepto, tasa numeric, monto_centavos bigint, desde date
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  nuevo_id bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conceptos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF btrim(codigo) = '' THEN RETURN 'LIQ-CONCEPTO-CODIGO-REQUERIDO'; END IF;
  IF btrim(nombre) = '' THEN RETURN 'LIQ-CONCEPTO-NOMBRE-REQUERIDO'; END IF;
  IF orden IS NULL OR orden < 0 THEN RETURN 'LIQ-CONCEPTO-ORDEN-INVALIDO'; END IF;
  IF tipo NOT IN ('APORTE', 'CONTRIBUCION', 'BONIFICACION', 'DESCUENTO')
     OR alcance NOT IN ('EMPLEADO', 'CATEGORIA') THEN
    RETURN 'LIQ-CONCEPTO-ALCANCE-INVALIDO';
  END IF;
  IF desde IS NULL OR EXTRACT(DAY FROM desde) <> 1 THEN RETURN 'LIQ-TASA-VIGENCIA-INVALIDA'; END IF;
  IF tipo IN ('BONIFICACION', 'DESCUENTO') THEN
    IF etapa IS NULL THEN RETURN 'LIQ-CONCEPTO-ETAPA-REQUERIDA'; END IF;
    IF base IS NULL THEN RETURN 'LIQ-CONCEPTO-BASE-REQUERIDA'; END IF;
    IF forma IS NULL THEN RETURN 'LIQ-CONCEPTO-FORMA-REQUERIDA'; END IF;
  ELSE
    etapa := NULL; base := NULL; forma := NULL; monto_centavos := NULL;
  END IF;
  IF forma = 'PORCENTAJE' AND (tasa IS NULL OR tasa <> tasa OR tasa < 0 OR tasa > 100) THEN
    RETURN 'LIQ-TASA-VALOR-INVALIDO';
  END IF;
  IF forma = 'FIJO' AND (monto_centavos IS NULL OR monto_centavos <= 0) THEN
    RETURN 'LIQ-CONCEPTO-MONTO-INVALIDO';
  END IF;

  BEGIN
    INSERT INTO public.conceptos (empresa_id, codigo, nombre, tipo, alcance, orden)
      VALUES (empresa, btrim(codigo), btrim(nombre), tipo, alcance, orden)
      RETURNING id INTO nuevo_id;
    INSERT INTO public.conceptos_valores
      (concepto_id, tasa, vigente_desde, etapa, base, forma, monto_centavos, orden_aplicacion)
      VALUES (nuevo_id, CASE WHEN forma = 'FIJO' THEN 0 ELSE tasa END, desde,
        etapa, base, forma, monto_centavos, orden);
  EXCEPTION WHEN unique_violation THEN
    RETURN 'LIQ-CONCEPTO-DUPLICADO';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- UC-28 · RN-LIQ-34/35: nueva vigencia para un concepto configurable.
CREATE FUNCTION private.cargar_vigencia_concepto(
  concepto bigint, etapa public.tipo_etapa_concepto, base public.tipo_base_concepto,
  forma public.tipo_forma_concepto, tasa numeric, monto_centavos bigint, desde date
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  tipo_padre public.tipo_concepto;
  actual record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conceptos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT c.tipo INTO tipo_padre FROM public.conceptos c
  WHERE c.id = concepto AND c.activo;
  IF NOT FOUND THEN RETURN 'LIQ-CONCEPTO-NO-ENCONTRADO'; END IF;
  IF desde IS NULL OR EXTRACT(DAY FROM desde) <> 1 THEN RETURN 'LIQ-TASA-VIGENCIA-INVALIDA'; END IF;
  IF tipo_padre IN ('BONIFICACION', 'DESCUENTO') THEN
    IF etapa IS NULL THEN RETURN 'LIQ-CONCEPTO-ETAPA-REQUERIDA'; END IF;
    IF base IS NULL THEN RETURN 'LIQ-CONCEPTO-BASE-REQUERIDA'; END IF;
    IF forma IS NULL THEN RETURN 'LIQ-CONCEPTO-FORMA-REQUERIDA'; END IF;
  ELSE
    RETURN 'LIQ-CONCEPTO-NO-ENCONTRADO'; -- los aportes usan cargar_tasa_concepto
  END IF;
  IF forma = 'PORCENTAJE' AND (tasa IS NULL OR tasa <> tasa OR tasa < 0 OR tasa > 100) THEN
    RETURN 'LIQ-TASA-VALOR-INVALIDO';
  END IF;
  IF forma = 'FIJO' AND (monto_centavos IS NULL OR monto_centavos <= 0) THEN
    RETURN 'LIQ-CONCEPTO-MONTO-INVALIDO';
  END IF;

  BEGIN
    SELECT v.* INTO actual FROM public.conceptos_valores v
    WHERE v.concepto_id = concepto AND v.vigente_hasta IS NULL
    FOR UPDATE;
    IF FOUND THEN
      IF desde <= actual.vigente_desde THEN RETURN 'TASA-VIGENCIA-SOLAPADA'; END IF;
      UPDATE public.conceptos_valores SET vigente_hasta = desde - 1 WHERE id = actual.id;
    END IF;
    INSERT INTO public.conceptos_valores
      (concepto_id, tasa, vigente_desde, etapa, base, forma, monto_centavos, orden_aplicacion)
      VALUES (concepto, CASE WHEN forma = 'FIJO' THEN 0 ELSE tasa END, desde,
        etapa, base, forma, monto_centavos, NULL);
  EXCEPTION WHEN SQLSTATE '23P01' OR SQLSTATE '23505' THEN
    RETURN 'TASA-VIGENCIA-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- UC-28 · RN-LIQ-33: asigna por empleado o por categoría, sin aplicación automática.
CREATE FUNCTION private.asignar_concepto(
  concepto bigint, empleado bigint, categoria bigint, desde date, hasta date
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
     OR NOT ('conceptos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF (empleado IS NULL) = (categoria IS NULL) THEN RETURN 'LIQ-ASIGNACION-INVALIDA'; END IF;
  IF desde IS NULL THEN RETURN 'LIQ-TASA-VIGENCIA-INVALIDA'; END IF;
  IF hasta IS NOT NULL AND hasta < desde THEN RETURN 'LIQ-TASA-VIGENCIA-INVALIDA'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conceptos WHERE id = concepto AND activo) THEN
    RETURN 'LIQ-CONCEPTO-NO-ENCONTRADO';
  END IF;
  BEGIN
    INSERT INTO public.conceptos_asignaciones
      (concepto_id, empleado_id, categoria_id, vigente_desde, vigente_hasta)
      VALUES (concepto, empleado, categoria, desde, hasta);
  EXCEPTION WHEN SQLSTATE '23P01' THEN
    RETURN 'LIQ-ASIGNACION-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_concepto(bigint, text, text, public.tipo_concepto,
    public.tipo_alcance_concepto, smallint, public.tipo_etapa_concepto, public.tipo_base_concepto,
    public.tipo_forma_concepto, numeric, bigint, date),
  private.cargar_vigencia_concepto(bigint, public.tipo_etapa_concepto, public.tipo_base_concepto,
    public.tipo_forma_concepto, numeric, bigint, date),
  private.asignar_concepto(bigint, bigint, bigint, date, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_concepto(bigint, text, text, public.tipo_concepto,
    public.tipo_alcance_concepto, smallint, public.tipo_etapa_concepto, public.tipo_base_concepto,
    public.tipo_forma_concepto, numeric, bigint, date),
  private.cargar_vigencia_concepto(bigint, public.tipo_etapa_concepto, public.tipo_base_concepto,
    public.tipo_forma_concepto, numeric, bigint, date),
  private.asignar_concepto(bigint, bigint, bigint, date, date)
  TO rrhh_app;--> statement-breakpoint

-- UC-28: el listado ampliado con alcance, vigencias completas y asignaciones.
CREATE OR REPLACE FUNCTION private.consultar_conceptos()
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
      'id', c.id, 'codigo', c.codigo, 'nombre', c.nombre, 'tipo', c.tipo,
      'alcance', c.alcance, 'orden', c.orden, 'activo', c.activo,
      'valores', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', v.id, 'tasa', v.tasa, 'etapa', v.etapa, 'base', v.base, 'forma', v.forma,
          'montoCentavos', v.monto_centavos, 'ordenAplicacion', v.orden_aplicacion,
          'vigenteDesde', v.vigente_desde, 'vigenteHasta', v.vigente_hasta
        ) ORDER BY v.vigente_desde)
        FROM public.conceptos_valores v WHERE v.concepto_id = c.id
      ), '[]'::jsonb),
      'asignaciones', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', a.id, 'empleadoId', a.empleado_id, 'categoriaId', a.categoria_id,
          'empleadoNombre', CASE WHEN e.id IS NULL THEN NULL ELSE concat_ws(', ', e.apellido, e.nombres) END,
          'categoriaNombre', ca.nombre,
          'vigenteDesde', a.vigente_desde, 'vigenteHasta', a.vigente_hasta
        ) ORDER BY a.vigente_desde)
        FROM public.conceptos_asignaciones a
        LEFT JOIN public.empleados e ON e.id = a.empleado_id
        LEFT JOIN public.categorias ca ON ca.id = a.categoria_id
        WHERE a.concepto_id = c.id
      ), '[]'::jsonb)
    ) ORDER BY c.orden, c.codigo)
    FROM public.conceptos c
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.consultar_conceptos()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_conceptos() TO rrhh_app;
