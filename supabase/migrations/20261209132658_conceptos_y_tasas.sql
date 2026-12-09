CREATE TABLE "conceptos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conceptos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"tipo" "tipo_concepto" NOT NULL,
	"orden" smallint NOT NULL,
	"activo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conceptos_valores" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conceptos_valores_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"concepto_id" bigint NOT NULL,
	"tasa" numeric(6, 3) NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	CONSTRAINT "conceptos_valores_tasa_en_rango" CHECK ("conceptos_valores"."tasa" >= 0 and "conceptos_valores"."tasa" <= 100 and "conceptos_valores"."tasa" <> 'NaN'::numeric),
	CONSTRAINT "conceptos_valores_desde_primer_dia" CHECK (extract(day from "conceptos_valores"."vigente_desde") = 1),
	CONSTRAINT "conceptos_valores_rango_valido" CHECK ("conceptos_valores"."vigente_hasta" is null or "conceptos_valores"."vigente_hasta" >= "conceptos_valores"."vigente_desde")
);
--> statement-breakpoint
ALTER TABLE "conceptos" ADD CONSTRAINT "conceptos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conceptos_valores" ADD CONSTRAINT "conceptos_valores_concepto_id_conceptos_id_fk" FOREIGN KEY ("concepto_id") REFERENCES "public"."conceptos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conceptos_empresa_codigo" ON "conceptos" USING btree ("empresa_id","codigo");--> statement-breakpoint
ALTER TABLE public.conceptos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.conceptos_valores ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.conceptos, public.conceptos_valores FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- RN-LIQ-04: una sola tasa vigente por concepto y sin solapamientos.
CREATE UNIQUE INDEX conceptos_valores_una_vigente
  ON public.conceptos_valores (concepto_id) WHERE vigente_hasta IS NULL;--> statement-breakpoint
ALTER TABLE public.conceptos_valores
  ADD CONSTRAINT conceptos_valores_sin_solapamiento
  EXCLUDE USING gist (concepto_id WITH =, daterange(vigente_desde, COALESCE(vigente_hasta, 'infinity'::date), '[]') WITH &&);

-- RN-LIQ-04: un valor cerrado no se modifica ni se borra; el abierto solo se puede cerrar.
CREATE FUNCTION private.proteger_historial_tasa()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.vigente_hasta IS NOT NULL THEN
      RAISE EXCEPTION 'Un valor de tasa cerrado no se puede borrar' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.vigente_hasta IS NOT NULL THEN
    RAISE EXCEPTION 'Un valor de tasa cerrado no se puede modificar' USING ERRCODE = '23514';
  END IF;
  IF NEW.concepto_id <> OLD.concepto_id OR NEW.tasa <> OLD.tasa OR NEW.vigente_desde <> OLD.vigente_desde THEN
    RAISE EXCEPTION 'Un valor de tasa vigente solo se puede cerrar' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER conceptos_valores_proteger_historial
BEFORE UPDATE OR DELETE ON public.conceptos_valores
FOR EACH ROW EXECUTE FUNCTION private.proteger_historial_tasa();--> statement-breakpoint
REVOKE ALL ON FUNCTION private.proteger_historial_tasa() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Carga inicial de conceptos, sin tasas (03-der, sección 7).
CREATE FUNCTION private.cargar_conceptos_iniciales(empresa bigint)
RETURNS void LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.conceptos (empresa_id, codigo, nombre, tipo, orden)
  VALUES (empresa, 'JUBILACION', 'Jubilación', 'APORTE', 1),
         (empresa, 'INSSJP', 'INSSJP', 'APORTE', 2),
         (empresa, 'OBRA_SOCIAL', 'Obra social', 'APORTE', 3),
         (empresa, 'SINDICATO', 'Sindicato', 'APORTE', 4),
         (empresa, 'JUBILACION_CONTRIBUCION', 'Jubilación (contribución patronal)', 'CONTRIBUCION', 5),
         (empresa, 'INSSJP_CONTRIBUCION', 'INSSJP (contribución patronal)', 'CONTRIBUCION', 6),
         (empresa, 'OBRA_SOCIAL_CONTRIBUCION', 'Obra social (contribución patronal)', 'CONTRIBUCION', 7),
         (empresa, 'SINDICATO_CONTRIBUCION', 'Sindicato (contribución patronal)', 'CONTRIBUCION', 8)
  ON CONFLICT (empresa_id, codigo) DO NOTHING;
$$;--> statement-breakpoint
CREATE FUNCTION private.inicializar_conceptos()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.cargar_conceptos_iniciales(NEW.id);
  RETURN NEW;
END;
$$;--> statement-breakpoint
SELECT private.cargar_conceptos_iniciales(id) FROM public.empresas;--> statement-breakpoint
CREATE TRIGGER inicializar_conceptos_empresa AFTER INSERT ON public.empresas
FOR EACH ROW EXECUTE FUNCTION private.inicializar_conceptos();--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cargar_conceptos_iniciales(bigint), private.inicializar_conceptos()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE FUNCTION private.cargar_tasa_concepto(concepto bigint, tasa numeric, desde date)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actual record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'conceptos:administrar' = ANY(actor.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF tasa IS NULL OR tasa <> tasa OR tasa < 0 OR tasa > 100 THEN RETURN 'LIQ-TASA-VALOR-INVALIDO'; END IF;
  IF desde IS NULL OR EXTRACT(DAY FROM desde) <> 1 THEN RETURN 'LIQ-TASA-VIGENCIA-INVALIDA'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conceptos WHERE id = concepto AND activo) THEN
    RETURN 'LIQ-CONCEPTO-NO-ENCONTRADO';
  END IF;

  BEGIN
    SELECT v.* INTO actual FROM public.conceptos_valores v
    WHERE v.concepto_id = concepto AND v.vigente_hasta IS NULL
    FOR UPDATE;
    IF FOUND THEN
      IF desde <= actual.vigente_desde THEN RETURN 'TASA-VIGENCIA-SOLAPADA'; END IF;
      UPDATE public.conceptos_valores SET vigente_hasta = desde - 1 WHERE id = actual.id;
    END IF;

    INSERT INTO public.conceptos_valores (concepto_id, tasa, vigente_desde)
    VALUES (concepto, tasa, desde);
  EXCEPTION WHEN SQLSTATE '23P01' OR SQLSTATE '23505' THEN
    RETURN 'TASA-VIGENCIA-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cargar_tasa_concepto(bigint, numeric, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.cargar_tasa_concepto(bigint, numeric, date) TO rrhh_app;

CREATE FUNCTION private.consultar_conceptos()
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
      'orden', c.orden, 'activo', c.activo,
      'valores', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', v.id, 'tasa', v.tasa, 'vigenteDesde', v.vigente_desde, 'vigenteHasta', v.vigente_hasta
        ) ORDER BY v.vigente_desde)
        FROM public.conceptos_valores v WHERE v.concepto_id = c.id
      ), '[]'::jsonb)
    ) ORDER BY c.orden, c.codigo)
    FROM public.conceptos c
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.consultar_conceptos()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_conceptos() TO rrhh_app;