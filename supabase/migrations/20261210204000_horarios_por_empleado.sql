CREATE TYPE "public"."horario_regla_tipo" AS ENUM('SEMANAL', 'MENSUAL');--> statement-breakpoint
CREATE TABLE "empleado_horarios" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_horarios_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	"semanas_ciclo" smallint DEFAULT 1 NOT NULL,
	"motivo" text,
	CONSTRAINT "empleado_horarios_rango_valido" CHECK ("empleado_horarios"."vigente_hasta" is null or "empleado_horarios"."vigente_hasta" >= "empleado_horarios"."vigente_desde"),
	CONSTRAINT "empleado_horarios_ciclo_valido" CHECK ("empleado_horarios"."semanas_ciclo" between 1 and 26)
);--> statement-breakpoint
CREATE TABLE "empleado_horario_reglas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_horario_reglas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"horario_id" bigint NOT NULL,
	"tipo" "horario_regla_tipo" NOT NULL,
	"dia_semana" smallint NOT NULL,
	"semana_ciclo" smallint,
	"ocurrencia" smallint,
	CONSTRAINT "empleado_horario_reglas_dia_valido" CHECK ("empleado_horario_reglas"."dia_semana" between 1 and 7),
	CONSTRAINT "empleado_horario_reglas_tipo_coherente" CHECK (
    ("empleado_horario_reglas"."tipo" = 'SEMANAL' and "empleado_horario_reglas"."semana_ciclo" is not null and "empleado_horario_reglas"."ocurrencia" is null
      and "empleado_horario_reglas"."semana_ciclo" >= 1)
    or ("empleado_horario_reglas"."tipo" = 'MENSUAL' and "empleado_horario_reglas"."ocurrencia" is not null and "empleado_horario_reglas"."semana_ciclo" is null
      and "empleado_horario_reglas"."ocurrencia" between 1 and 5))
);--> statement-breakpoint
CREATE TABLE "empleado_horario_excepciones" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_horario_excepciones_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"horario_id" bigint NOT NULL,
	"fecha" date NOT NULL,
	"sin_jornada" boolean NOT NULL
);--> statement-breakpoint
CREATE TABLE "empleado_horario_tramos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_horario_tramos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"regla_id" bigint,
	"excepcion_id" bigint,
	"minuto_desde" smallint NOT NULL,
	"minuto_hasta" smallint NOT NULL,
	CONSTRAINT "empleado_horario_tramos_desde_valido" CHECK ("empleado_horario_tramos"."minuto_desde" between 0 and 1439),
	CONSTRAINT "empleado_horario_tramos_hasta_valido" CHECK ("empleado_horario_tramos"."minuto_hasta" between 1 and 1440),
	CONSTRAINT "empleado_horario_tramos_no_vacio" CHECK ("empleado_horario_tramos"."minuto_desde" <> "empleado_horario_tramos"."minuto_hasta"),
	CONSTRAINT "empleado_horario_tramos_un_padre" CHECK (num_nonnulls("empleado_horario_tramos"."regla_id", "empleado_horario_tramos"."excepcion_id") = 1)
);--> statement-breakpoint
ALTER TABLE "empleado_horarios" ADD CONSTRAINT "empleado_horarios_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_horario_reglas" ADD CONSTRAINT "empleado_horario_reglas_horario_id_empleado_horarios_id_fk" FOREIGN KEY ("horario_id") REFERENCES "public"."empleado_horarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_horario_excepciones" ADD CONSTRAINT "empleado_horario_excepciones_horario_id_empleado_horarios_id_fk" FOREIGN KEY ("horario_id") REFERENCES "public"."empleado_horarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_horario_tramos" ADD CONSTRAINT "empleado_horario_tramos_regla_id_empleado_horario_reglas_id_fk" FOREIGN KEY ("regla_id") REFERENCES "public"."empleado_horario_reglas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_horario_tramos" ADD CONSTRAINT "empleado_horario_tramos_excepcion_id_empleado_horario_excepciones_id_fk" FOREIGN KEY ("excepcion_id") REFERENCES "public"."empleado_horario_excepciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "empleado_horarios_unico_vigente" ON "empleado_horarios" USING btree ("empleado_id") WHERE "empleado_horarios"."vigente_hasta" is null;--> statement-breakpoint
CREATE INDEX "empleado_horarios_empleado_idx" ON "empleado_horarios" USING btree ("empleado_id","vigente_desde");--> statement-breakpoint
CREATE UNIQUE INDEX "empleado_horario_reglas_unica" ON "empleado_horario_reglas" USING btree ("horario_id","tipo","dia_semana","semana_ciclo","ocurrencia") NULLS NOT DISTINCT;--> statement-breakpoint
CREATE INDEX "empleado_horario_reglas_horario_idx" ON "empleado_horario_reglas" USING btree ("horario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "empleado_horario_excepciones_fecha_unico" ON "empleado_horario_excepciones" USING btree ("horario_id","fecha");--> statement-breakpoint
CREATE INDEX "empleado_horario_tramos_regla_idx" ON "empleado_horario_tramos" USING btree ("regla_id");--> statement-breakpoint
CREATE INDEX "empleado_horario_tramos_excepcion_idx" ON "empleado_horario_tramos" USING btree ("excepcion_id");--> statement-breakpoint
-- RN-HOR-01: las vigencias de horario de un empleado nunca se solapan.
ALTER TABLE "empleado_horarios" ADD CONSTRAINT "empleado_horarios_sin_solape"
  EXCLUDE USING gist ("empleado_id" WITH =, daterange("vigente_desde", "vigente_hasta", '[]') WITH &&);--> statement-breakpoint
ALTER TABLE public.empleado_horarios ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.empleado_horario_reglas ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.empleado_horario_excepciones ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.empleado_horario_tramos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.empleado_horarios, public.empleado_horario_reglas, public.empleado_horario_excepciones, public.empleado_horario_tramos FROM PUBLIC, anon, authenticated, service_role, rrhh_app;