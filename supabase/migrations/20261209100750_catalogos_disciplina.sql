CREATE TABLE "niveles_sancion" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "niveles_sancion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"peso_riesgo" smallint NOT NULL,
	"vigencia_meses" smallint NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "niveles_sancion_peso_positivo" CHECK ("niveles_sancion"."peso_riesgo" > 0),
	CONSTRAINT "niveles_sancion_vigencia_positiva" CHECK ("niveles_sancion"."vigencia_meses" > 0)
);
--> statement-breakpoint
CREATE TABLE "sanciones" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sanciones_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"nivel_sancion_id" bigint NOT NULL,
	"fecha_hecho" date NOT NULL,
	"fecha_aplicacion" date NOT NULL,
	"titulo" text NOT NULL,
	"descripcion" text,
	"estado" "estado_sancion" DEFAULT 'VIGENTE' NOT NULL,
	"vencimiento_en" date NOT NULL,
	"impuesta_por" uuid NOT NULL,
	"anulada_por" uuid,
	"motivo_anulacion" text,
	CONSTRAINT "sanciones_fechas_validas" CHECK ("sanciones"."fecha_aplicacion" >= "sanciones"."fecha_hecho"),
	CONSTRAINT "sanciones_motivo_anulacion" CHECK (("sanciones"."estado" = 'ANULADA') = ("sanciones"."motivo_anulacion" is not null))
);
--> statement-breakpoint
CREATE TABLE "tipos_falta" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tipos_falta_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"descuenta_sueldo" boolean NOT NULL,
	"exige_certificado" boolean DEFAULT false NOT NULL,
	"activo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "niveles_sancion" ADD CONSTRAINT "niveles_sancion_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanciones" ADD CONSTRAINT "sanciones_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanciones" ADD CONSTRAINT "sanciones_nivel_sancion_id_niveles_sancion_id_fk" FOREIGN KEY ("nivel_sancion_id") REFERENCES "public"."niveles_sancion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanciones" ADD CONSTRAINT "sanciones_impuesta_por_usuarios_id_fk" FOREIGN KEY ("impuesta_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanciones" ADD CONSTRAINT "sanciones_anulada_por_usuarios_id_fk" FOREIGN KEY ("anulada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tipos_falta" ADD CONSTRAINT "tipos_falta_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "niveles_sancion_empresa_codigo" ON "niveles_sancion" USING btree ("empresa_id","codigo");--> statement-breakpoint
CREATE INDEX "sanciones_nivel" ON "sanciones" USING btree ("nivel_sancion_id");--> statement-breakpoint
CREATE INDEX "sanciones_empleado_fecha" ON "sanciones" USING btree ("empleado_id","fecha_aplicacion");--> statement-breakpoint
CREATE INDEX "sanciones_estado_vencimiento" ON "sanciones" USING btree ("estado","vencimiento_en");--> statement-breakpoint
CREATE UNIQUE INDEX "tipos_falta_empresa_codigo" ON "tipos_falta" USING btree ("empresa_id","codigo");
ALTER TABLE public.tipos_falta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.niveles_sancion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sanciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tipos_falta, public.niveles_sancion, public.sanciones
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE FUNCTION private.cargar_catalogos_disciplina(empresa bigint)
RETURNS void LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.tipos_falta (empresa_id, codigo, nombre, descuenta_sueldo)
  VALUES (empresa, 'INJUSTIFICADA', 'Injustificada', false),
         (empresa, 'ENFERMEDAD', 'Enfermedad', false),
         (empresa, 'MOTIVO_PARTICULAR', 'Motivo particular', false),
         (empresa, 'DUELLO', 'Duelo', false)
  ON CONFLICT (empresa_id, codigo) DO NOTHING;

  INSERT INTO public.niveles_sancion (empresa_id, codigo, nombre, peso_riesgo, vigencia_meses)
  VALUES (empresa, 'LEVE', 'Leve', 1, 6), (empresa, 'MEDIA', 'Media', 2, 12),
         (empresa, 'GRAVE', 'Grave', 3, 18), (empresa, 'GRAVISIMA', 'Gravísima', 4, 24)
  ON CONFLICT (empresa_id, codigo) DO NOTHING;
$$;

CREATE FUNCTION private.inicializar_catalogos_disciplina()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.cargar_catalogos_disciplina(NEW.id);
  RETURN NEW;
END;
$$;

SELECT private.cargar_catalogos_disciplina(id) FROM public.empresas;
CREATE TRIGGER inicializar_catalogos_disciplina AFTER INSERT ON public.empresas
FOR EACH ROW EXECUTE FUNCTION private.inicializar_catalogos_disciplina();

CREATE FUNCTION private.desactivar_nivel_sancion(objetivo bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'disciplina:administrar' = ANY(actor.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  UPDATE public.niveles_sancion SET activo = false WHERE id = objetivo;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.cargar_catalogos_disciplina(bigint),
  private.inicializar_catalogos_disciplina(), private.desactivar_nivel_sancion(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.desactivar_nivel_sancion(bigint) TO rrhh_app;
