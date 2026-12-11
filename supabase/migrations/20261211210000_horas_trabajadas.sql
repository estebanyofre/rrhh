CREATE TYPE "public"."origen_horas" AS ENUM('HORARIO', 'MANUAL');--> statement-breakpoint
CREATE TYPE "public"."recargo_horas_tipo" AS ENUM('HABIL', 'SABADO', 'DOMINGO', 'FERIADO');--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD COLUMN "origen" "origen_horas" DEFAULT 'MANUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD COLUMN "motivo" text;--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD COLUMN "corregido_por" uuid;--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD COLUMN "corregido_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD CONSTRAINT "cargas_horarias_motivo_de_correccion" CHECK ("cargas_horarias"."motivo" IS NULL OR btrim("cargas_horarias"."motivo") <> '');--> statement-breakpoint
CREATE TABLE "recargos_horas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "recargos_horas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"tipo" "recargo_horas_tipo" NOT NULL,
	"tasa_milesimas" integer NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	"motivo" text,
	CONSTRAINT "recargos_horas_tasa_valida" CHECK ("recargos_horas"."tasa_milesimas" >= 0 and "recargos_horas"."tasa_milesimas" <= 100000),
	CONSTRAINT "recargos_horas_rango_valido" CHECK ("recargos_horas"."vigente_hasta" is null or "recargos_horas"."vigente_hasta" >= "recargos_horas"."vigente_desde")
);--> statement-breakpoint
ALTER TABLE "recargos_horas" ADD CONSTRAINT "recargos_horas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recargos_horas_unico_vigente" ON "recargos_horas" USING btree ("empresa_id","tipo") WHERE "recargos_horas"."vigente_hasta" is null;--> statement-breakpoint
CREATE INDEX "recargos_horas_empresa_idx" ON "recargos_horas" USING btree ("empresa_id","tipo","vigente_desde");--> statement-breakpoint
ALTER TABLE public.cargas_horarias ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.recargos_horas ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.cargas_horarias, public.recargos_horas FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
