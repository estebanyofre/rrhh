CREATE TABLE "planillas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "planillas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"periodo_id" bigint NOT NULL,
	"estado" "estado_planilla" DEFAULT 'BORRADOR' NOT NULL,
	"generado_por" uuid,
	"generado_en" timestamp with time zone,
	"enviado_por" uuid,
	"enviado_en" timestamp with time zone,
	"motivo_devolucion" text,
	"pagada_en" date,
	"observaciones" text,
	"total_remuneracion_bruta" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_descuento_faltas" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_aportes" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_contribuciones" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_ajustes" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_neto_relacion_dependencia" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_monotributo" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_neto_pagar" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_costo_laboral" numeric(12, 2) DEFAULT '0' NOT NULL,
	CONSTRAINT "planillas_fecha_pago_coherente" CHECK (("planillas"."estado" = 'PAGADA') = ("planillas"."pagada_en" is not null))
);
--> statement-breakpoint
ALTER TABLE "planillas" ADD CONSTRAINT "planillas_periodo_id_periodos_liquidacion_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos_liquidacion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planillas" ADD CONSTRAINT "planillas_generado_por_usuarios_id_fk" FOREIGN KEY ("generado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planillas" ADD CONSTRAINT "planillas_enviado_por_usuarios_id_fk" FOREIGN KEY ("enviado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planillas_periodo_unico" ON "planillas" USING btree ("periodo_id");--> statement-breakpoint
ALTER TABLE public.planillas ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.planillas FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
