-- TK-27 · M4.2 (RN-LIQ-38 a RN-LIQ-41): presentismo por categoría y vigencia
-- (UC-45) y propuesta/decisión por línea de borrador (UC-46). La pendiente
-- bloquea el envío; el aplicado entra en la etapa bruto de la línea.

CREATE TYPE public.presentismo_estado AS ENUM ('PENDIENTE', 'APLICADO', 'DESCARTADO');--> statement-breakpoint

-- UC-45 · RN-LIQ-38: una configuración vigente por categoría; fijo o
-- porcentaje sobre salario básico o sobre el bruto sin faltas.
CREATE TABLE public.presentismos (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "categoria_id" bigint NOT NULL,
  "forma" public.tipo_forma_concepto NOT NULL,
  "base" public.tipo_base_concepto NOT NULL,
  "tasa" numeric(6, 3),
  "monto_centavos" bigint,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  CONSTRAINT "presentismos_forma_coherente" CHECK (
    (forma = 'FIJO' AND monto_centavos IS NOT NULL AND monto_centavos > 0 AND tasa IS NULL)
    OR (forma = 'PORCENTAJE' AND tasa IS NOT NULL AND monto_centavos IS NULL)
  ),
  CONSTRAINT "presentismos_base_conocida" CHECK (base IN ('SALARIO_BASICO', 'BRUTO_SIN_FALTAS')),
  CONSTRAINT "presentismos_desde_primer_dia" CHECK (extract(day from vigente_desde) = 1),
  CONSTRAINT "presentismos_rango_valido"
    CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde)
);--> statement-breakpoint

ALTER TABLE public.presentismos
  ADD CONSTRAINT "presentismos_categoria_fk" FOREIGN KEY ("categoria_id")
    REFERENCES public.categorias("id") ON DELETE CASCADE;--> statement-breakpoint

CREATE UNIQUE INDEX presentismos_una_vigente
  ON public.presentismos (categoria_id) WHERE vigente_hasta IS NULL;--> statement-breakpoint

ALTER TABLE public.presentismos
  ADD CONSTRAINT presentismos_sin_solapamiento
    EXCLUDE USING gist (categoria_id WITH =,
      daterange(vigente_desde, COALESCE(vigente_hasta, 'infinity'::date), '[]') WITH &&);--> statement-breakpoint

-- UC-46 · RN-LIQ-39/41: una propuesta por planilla y empleado, con la regla,
-- las faltas computadas y la decisión auditada.
CREATE TABLE public.presentismo_propuestas (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "planilla_id" bigint NOT NULL,
  "empleado_id" bigint NOT NULL,
  "categoria_id" bigint,
  "forma" public.tipo_forma_concepto NOT NULL,
  "base" public.tipo_base_concepto NOT NULL,
  "tasa" numeric(6, 3),
  "monto_centavos" bigint,
  "vigencia_usada" date NOT NULL,
  "faltas_injustificadas" smallint NOT NULL DEFAULT 0,
  "faltas_justificadas" smallint NOT NULL DEFAULT 0,
  "dias_programados" smallint NOT NULL,
  "dias_trabajados" smallint NOT NULL,
  "importe_centavos" bigint NOT NULL,
  "estado" public.presentismo_estado NOT NULL DEFAULT 'PENDIENTE',
  "avisado" boolean NOT NULL DEFAULT false,
  "decidido_por" uuid,
  "decidido_en" timestamptz,
  "motivo" text,
  CONSTRAINT "presentismo_propuestas_unico" UNIQUE (planilla_id, empleado_id),
  CONSTRAINT "presentismo_propuestas_dias_validos" CHECK (
    dias_programados >= 0 AND dias_trabajados >= 0 AND dias_trabajados <= dias_programados
  ),
  CONSTRAINT "presentismo_propuestas_importe_no_negativo" CHECK (importe_centavos >= 0)
);--> statement-breakpoint

ALTER TABLE public.presentismo_propuestas
  ADD CONSTRAINT "presentismo_propuestas_planilla_fk" FOREIGN KEY ("planilla_id")
    REFERENCES public.planillas("id") ON DELETE CASCADE,
  ADD CONSTRAINT "presentismo_propuestas_empleado_fk" FOREIGN KEY ("empleado_id")
    REFERENCES public.empleados("id") ON DELETE CASCADE,
  ADD CONSTRAINT "presentismo_propuestas_categoria_fk" FOREIGN KEY ("categoria_id")
    REFERENCES public.categorias("id") ON DELETE SET NULL;--> statement-breakpoint

-- UC-45 · RN-LIQ-38: guardar la configuración cerrando la vigencia anterior.
CREATE FUNCTION private.guardar_presentismo(
  categoria bigint, forma public.tipo_forma_concepto, base public.tipo_base_concepto,
  tasa numeric, monto_centavos bigint, desde date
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
     OR NOT ('conceptos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categorias WHERE id = categoria) THEN
    RETURN 'LIQ-CONCEPTO-NO-ENCONTRADO';
  END IF;
  IF forma NOT IN ('FIJO', 'PORCENTAJE') OR base NOT IN ('SALARIO_BASICO', 'BRUTO_SIN_FALTAS') THEN
    RETURN 'LIQ-PRESENTISMO-VALOR-INVALIDO';
  END IF;
  IF desde IS NULL OR EXTRACT(DAY FROM desde) <> 1 THEN RETURN 'LIQ-PRESENTISMO-VIGENCIA-INVALIDA'; END IF;
  IF forma = 'FIJO' AND (monto_centavos IS NULL OR monto_centavos <= 0) THEN
    RETURN 'LIQ-PRESENTISMO-VALOR-INVALIDO';
  END IF;
  IF forma = 'PORCENTAJE' AND (tasa IS NULL OR tasa <> tasa OR tasa < 0 OR tasa > 100) THEN
    RETURN 'LIQ-PRESENTISMO-VALOR-INVALIDO';
  END IF;

  BEGIN
    SELECT p.* INTO actual FROM public.presentismos p
    WHERE p.categoria_id = categoria AND p.vigente_hasta IS NULL
    FOR UPDATE;
    IF FOUND THEN
      IF desde <= actual.vigente_desde THEN RETURN 'LIQ-PRESENTISMO-VIGENCIA-SOLAPADA'; END IF;
      UPDATE public.presentismos SET vigente_hasta = desde - 1 WHERE id = actual.id;
    END IF;
    INSERT INTO public.presentismos (categoria_id, forma, base, tasa, monto_centavos, vigente_desde)
      VALUES (categoria, forma, base, CASE WHEN forma = 'FIJO' THEN NULL ELSE tasa END, monto_centavos, desde);
  EXCEPTION WHEN SQLSTATE '23P01' OR SQLSTATE '23505' THEN
    RETURN 'LIQ-PRESENTISMO-VIGENCIA-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- UC-45: el listado de configuraciones con su categoría e historial.
CREATE FUNCTION private.consultar_presentismos()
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
      'id', p.id, 'categoriaId', p.categoria_id, 'categoriaNombre', c.nombre, 'modalidad', c.modalidad,
      'forma', p.forma, 'base', p.base, 'tasa', p.tasa, 'montoCentavos', p.monto_centavos,
      'vigenteDesde', p.vigente_desde, 'vigenteHasta', p.vigente_hasta, 'activo', p.vigente_hasta IS NULL
    ) ORDER BY c.nombre, p.vigente_desde)
    FROM public.presentismos p JOIN public.categorias c ON c.id = p.categoria_id
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- UC-46 · RN-LIQ-39: aplicar, descartar o revertir en borrador, auditado.
CREATE FUNCTION private.decidir_presentismo(
  planilla bigint, empleado bigint, accion text, p_motivo text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  estado_planilla public.estado_planilla;
  propuesta record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('planilla:generar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF accion NOT IN ('APLICAR', 'DESCARTAR', 'REVERTIR') THEN
    RETURN 'LIQ-PRESENTISMO-ESTADO-INVALIDO';
  END IF;
  SELECT p.estado INTO estado_planilla FROM public.planillas p WHERE p.id = planilla;
  IF NOT FOUND THEN RETURN 'LIQ-PERIODO-INVALIDO'; END IF;
  IF estado_planilla <> 'BORRADOR' THEN RETURN 'LIQ-TRANSICION-INVALIDA'; END IF;

  SELECT pp.* INTO propuesta FROM public.presentismo_propuestas pp
  WHERE pp.planilla_id = planilla AND pp.empleado_id = empleado
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIQ-PRESENTISMO-NO-ENCONTRADO'; END IF;

  IF accion = 'REVERTIR' THEN
    IF propuesta.estado = 'PENDIENTE' THEN RETURN 'LIQ-PRESENTISMO-ESTADO-INVALIDO'; END IF;
    UPDATE public.presentismo_propuestas SET estado = 'PENDIENTE', avisado = false,
      decidido_por = NULL, decidido_en = NULL,
      motivo = nullif(btrim(coalesce(p_motivo, '')), '')
    WHERE id = propuesta.id;
    RETURN NULL;
  END IF;

  IF propuesta.estado <> 'PENDIENTE' THEN RETURN 'LIQ-PRESENTISMO-ESTADO-INVALIDO'; END IF;
  UPDATE public.presentismo_propuestas SET
    estado = CASE WHEN accion = 'APLICAR' THEN 'APLICADO' ELSE 'DESCARTADO' END::public.presentismo_estado,
    avisado = false, decidido_por = actor.id, decidido_en = statement_timestamp(),
    motivo = nullif(btrim(coalesce(p_motivo, '')), '')
  WHERE id = propuesta.id;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIQ-41: la propuesta pendiente bloquea el envío a Finanzas.
CREATE OR REPLACE FUNCTION private.transicionar_planilla(periodo bigint, accion text, motivo text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  permiso text;
  actual public.planillas%ROWTYPE;
BEGIN
  permiso := CASE accion WHEN 'ENVIAR' THEN 'planilla:enviar' WHEN 'DEVOLVER' THEN 'planilla:devolver' END;
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo
      AND permiso = ANY(a.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  SELECT p.* INTO actual FROM public.planillas p WHERE p.periodo_id = periodo FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIQ-PERIODO-INVALIDO'; END IF;

  IF accion = 'ENVIAR' THEN
    IF actual.estado <> 'BORRADOR' THEN RETURN 'LIQ-TRANSICION-INVALIDA'; END IF;
    IF EXISTS (SELECT 1 FROM public.lineas_planilla WHERE planilla_id = actual.id AND estado = 'BLOQUEADA') THEN
      RETURN 'LIQ-LINEAS-BLOQUEADAS';
    END IF;
    IF EXISTS (SELECT 1 FROM public.presentismo_propuestas
        WHERE planilla_id = actual.id AND estado = 'PENDIENTE') THEN
      RETURN 'LIQ-PRESENTISMO-PENDIENTE';
    END IF;
    UPDATE public.planillas SET estado = 'ENVIADA_A_FINANZAS',
      enviado_por = nullif(current_setting('app.usuario_id', true), '')::uuid,
      enviado_en = statement_timestamp(), motivo_devolucion = NULL
    WHERE id = actual.id;
  ELSE
    IF actual.estado <> 'ENVIADA_A_FINANZAS' THEN RETURN 'LIQ-TRANSICION-INVALIDA'; END IF;
    IF motivo IS NULL OR motivo !~ '[^[:space:]]' THEN RETURN 'LIQ-MOTIVO-REQUERIDO'; END IF;
    UPDATE public.planillas SET estado = 'BORRADOR',
      motivo_devolucion = regexp_replace(motivo, '^[[:space:]]+|[[:space:]]+$', '', 'g')
    WHERE id = actual.id;
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_presentismo(bigint, public.tipo_forma_concepto,
    public.tipo_base_concepto, numeric, bigint, date),
  private.consultar_presentismos(),
  private.decidir_presentismo(bigint, bigint, text, text),
  private.transicionar_planilla(bigint, text, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_presentismo(bigint, public.tipo_forma_concepto,
    public.tipo_base_concepto, numeric, bigint, date),
  private.consultar_presentismos(),
  private.decidir_presentismo(bigint, bigint, text, text),
  private.transicionar_planilla(bigint, text, text)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.presentismos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presentismo_propuestas ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.presentismos, public.presentismo_propuestas
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-AUD-02: configuración y decisiones quedan auditadas.
CREATE TRIGGER auditar_presentismos
  AFTER INSERT OR UPDATE OR DELETE ON public.presentismos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_presentismo_propuestas
  AFTER INSERT OR UPDATE OR DELETE ON public.presentismo_propuestas
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
