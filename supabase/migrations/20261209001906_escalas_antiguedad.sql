CREATE TABLE "escalas_antiguedad" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "escalas_antiguedad_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"anios_desde" smallint NOT NULL,
	"anios_hasta" smallint,
	"dias" smallint NOT NULL,
	CONSTRAINT "escalas_antiguedad_desde_valido" CHECK ("escalas_antiguedad"."anios_desde" >= 0),
	CONSTRAINT "escalas_antiguedad_hasta_valido" CHECK ("escalas_antiguedad"."anios_hasta" > "escalas_antiguedad"."anios_desde"),
	CONSTRAINT "escalas_antiguedad_dias_positivos" CHECK ("escalas_antiguedad"."dias" > 0)
);
--> statement-breakpoint
ALTER TABLE "escalas_antiguedad" ADD CONSTRAINT "escalas_antiguedad_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE restrict ON UPDATE no action;
ALTER TABLE public.escalas_antiguedad ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.escalas_antiguedad FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

ALTER TABLE public.escalas_antiguedad
  ADD CONSTRAINT escalas_antiguedad_sin_solapamiento
  EXCLUDE USING gist (empresa_id WITH =, int4range(anios_desde, anios_hasta, '[]') WITH &&);
