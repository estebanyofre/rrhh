CREATE TYPE "public"."horas_adicionales_modo" AS ENUM('MINUTOS', 'TRAMO');--> statement-breakpoint
CREATE TABLE "horas_adicionales" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "horas_adicionales_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"fecha" date NOT NULL,
	"modo" "horas_adicionales_modo" NOT NULL,
	"minutos" smallint,
	"tramo_desde" smallint,
	"tramo_hasta" smallint,
	"motivo" text NOT NULL,
	CONSTRAINT "horas_adicionales_minutos" CHECK (
    ("horas_adicionales"."modo" = 'MINUTOS' and "horas_adicionales"."minutos" between 1 and 1440
      and "horas_adicionales"."tramo_desde" is null and "horas_adicionales"."tramo_hasta" is null)
    or ("horas_adicionales"."modo" = 'TRAMO' and "horas_adicionales"."minutos" is null
      and "horas_adicionales"."tramo_desde" between 0 and 1439 and "horas_adicionales"."tramo_hasta" between 1 and 1440
      and "horas_adicionales"."tramo_desde" <> "horas_adicionales"."tramo_hasta")),
	CONSTRAINT "horas_adicionales_motivo_no_vacio" CHECK (btrim("horas_adicionales"."motivo") <> '')
);--> statement-breakpoint
ALTER TABLE "horas_adicionales" ADD CONSTRAINT "horas_adicionales_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "horas_adicionales_carga_unica" ON "horas_adicionales" USING btree ("empleado_id","fecha","modo","minutos","tramo_desde","tramo_hasta") NULLS NOT DISTINCT;--> statement-breakpoint
CREATE INDEX "horas_adicionales_empleado_fecha_idx" ON "horas_adicionales" USING btree ("empleado_id","fecha");--> statement-breakpoint
ALTER TABLE public.horas_adicionales ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.horas_adicionales FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
