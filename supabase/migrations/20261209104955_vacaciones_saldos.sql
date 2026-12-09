CREATE TABLE "vacaciones_saldos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "vacaciones_saldos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"anio_periodo" smallint NOT NULL,
	"dias_corresponden" smallint NOT NULL,
	"anios_antiguedad" smallint NOT NULL,
	"dias_trabajados" smallint NOT NULL,
	"calculado_por" uuid,
	"calculado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vacaciones_saldos_dias_no_negativos" CHECK ("vacaciones_saldos"."dias_corresponden" >= 0),
	CONSTRAINT "vacaciones_saldos_antiguedad_no_negativa" CHECK ("vacaciones_saldos"."anios_antiguedad" >= 0),
	CONSTRAINT "vacaciones_saldos_dias_trabajados_no_negativos" CHECK ("vacaciones_saldos"."dias_trabajados" >= 0)
);
--> statement-breakpoint
ALTER TABLE "vacaciones_saldos" ADD CONSTRAINT "vacaciones_saldos_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vacaciones_saldos" ADD CONSTRAINT "vacaciones_saldos_calculado_por_usuarios_id_fk" FOREIGN KEY ("calculado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vacaciones_saldos_empleado_periodo_unico" ON "vacaciones_saldos" USING btree ("empleado_id","anio_periodo");
ALTER TABLE public.vacaciones_saldos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vacaciones_saldos FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
