CREATE TABLE "solicitudes_vacaciones" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "solicitudes_vacaciones_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"anio_periodo" smallint NOT NULL,
	"fecha_desde" date NOT NULL,
	"fecha_hasta" date NOT NULL,
	"dias" smallint NOT NULL,
	"estado" "estado_solicitud" DEFAULT 'SOLICITADA' NOT NULL,
	"comentario_solicitud" text,
	"revisada_por" uuid,
	"revisada_en" timestamp with time zone,
	"motivo_rechazo" text,
	"cancelada_por" uuid,
	"cancelada_en" timestamp with time zone,
	"comentario_cancelacion" text,
	CONSTRAINT "solicitudes_vacaciones_fechas_validas" CHECK ("solicitudes_vacaciones"."fecha_hasta" >= "solicitudes_vacaciones"."fecha_desde"),
	CONSTRAINT "solicitudes_vacaciones_dias_corridos" CHECK ("solicitudes_vacaciones"."dias" = ("solicitudes_vacaciones"."fecha_hasta" - "solicitudes_vacaciones"."fecha_desde") + 1),
	CONSTRAINT "solicitudes_vacaciones_rechazo_con_motivo" CHECK (("solicitudes_vacaciones"."estado" = 'RECHAZADA') = ("solicitudes_vacaciones"."motivo_rechazo" is not null))
);
--> statement-breakpoint
ALTER TABLE "solicitudes_vacaciones" ADD CONSTRAINT "solicitudes_vacaciones_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_vacaciones" ADD CONSTRAINT "solicitudes_vacaciones_revisada_por_usuarios_id_fk" FOREIGN KEY ("revisada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_vacaciones" ADD CONSTRAINT "solicitudes_vacaciones_cancelada_por_usuarios_id_fk" FOREIGN KEY ("cancelada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "solicitudes_vacaciones_empleado_periodo" ON "solicitudes_vacaciones" USING btree ("empleado_id","anio_periodo");--> statement-breakpoint
CREATE INDEX "solicitudes_vacaciones_empleado_estado" ON "solicitudes_vacaciones" USING btree ("empleado_id","estado","fecha_desde");--> statement-breakpoint
ALTER TABLE public.solicitudes_vacaciones ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.solicitudes_vacaciones FROM PUBLIC, anon, authenticated, service_role, rrhh_app;