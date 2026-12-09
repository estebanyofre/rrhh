CREATE TABLE "lineas_conceptos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "lineas_conceptos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"linea_planilla_id" bigint NOT NULL,
	"concepto_id" bigint,
	"concepto_valor_id" bigint,
	"tipo" "tipo_detalle" NOT NULL,
	"descripcion" text NOT NULL,
	"base" numeric(12, 2),
	"tasa" numeric(6, 3),
	"importe" numeric(12, 2) NOT NULL,
	"orden" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "lineas_conceptos_importe_positivo" CHECK ("lineas_conceptos"."importe" > 0 and "lineas_conceptos"."importe" <> 'NaN'::numeric),
	CONSTRAINT "lineas_conceptos_tipo_concepto" CHECK (("lineas_conceptos"."tipo" in ('BONIFICACION', 'DESCUENTO')) = ("lineas_conceptos"."concepto_id" is null)),
	CONSTRAINT "lineas_conceptos_tipo_calculo" CHECK (("lineas_conceptos"."tipo" in ('APORTE', 'CONTRIBUCION')) = ("lineas_conceptos"."base" is not null and "lineas_conceptos"."tasa" is not null))
);
--> statement-breakpoint
CREATE TABLE "lineas_planilla" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "lineas_planilla_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"planilla_id" bigint NOT NULL,
	"empleado_id" bigint NOT NULL,
	"legajo" text NOT NULL,
	"nombre_completo" text NOT NULL,
	"cuil" text,
	"cuit" text,
	"unidad_negocio_id" bigint NOT NULL,
	"unidad_negocio_nombre" text NOT NULL,
	"categoria_id" bigint,
	"categoria_nombre" text,
	"modalidad" "modalidad_categoria",
	"categoria_precio_id" bigint,
	"importe_unitario" numeric(12, 2),
	"forma_pago_id" bigint NOT NULL,
	"porcentaje_rd" numeric(5, 2) NOT NULL,
	"porcentaje_mt" numeric(5, 2) NOT NULL,
	"dias_periodo" smallint NOT NULL,
	"dias_con_actividad" smallint NOT NULL,
	"dias_falta" smallint DEFAULT 0 NOT NULL,
	"horas" numeric(8, 2),
	"remuneracion_bruta" numeric(12, 2),
	"descuento_faltas" numeric(12, 2),
	"base_calculo" numeric(12, 2),
	"base_relacion_dependencia" numeric(12, 2),
	"base_monotributo" numeric(12, 2),
	"total_aportes" numeric(12, 2),
	"total_contribuciones" numeric(12, 2),
	"total_ajustes" numeric(12, 2) DEFAULT '0' NOT NULL,
	"neto_relacion_dependencia" numeric(12, 2),
	"monto_monotributo" numeric(12, 2),
	"neto_pagar" numeric(12, 2),
	"costo_laboral" numeric(12, 2),
	"estado" "estado_linea" DEFAULT 'OK' NOT NULL,
	"alertas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "lineas_planilla_porcentajes" CHECK ("lineas_planilla"."porcentaje_rd" between 0 and 100 and "lineas_planilla"."porcentaje_mt" between 0 and 100 and "lineas_planilla"."porcentaje_rd" + "lineas_planilla"."porcentaje_mt" = 100),
	CONSTRAINT "lineas_planilla_datos_completos" CHECK ("lineas_planilla"."estado" = 'BLOQUEADA' or (
    "lineas_planilla"."categoria_id" is not null and "lineas_planilla"."categoria_nombre" is not null and "lineas_planilla"."modalidad" is not null and
    "lineas_planilla"."categoria_precio_id" is not null and "lineas_planilla"."importe_unitario" is not null and
    "lineas_planilla"."remuneracion_bruta" is not null and "lineas_planilla"."descuento_faltas" is not null and "lineas_planilla"."base_calculo" is not null and
    "lineas_planilla"."base_relacion_dependencia" is not null and "lineas_planilla"."base_monotributo" is not null and
    "lineas_planilla"."total_aportes" is not null and "lineas_planilla"."total_contribuciones" is not null and
    "lineas_planilla"."neto_relacion_dependencia" is not null and "lineas_planilla"."monto_monotributo" is not null and
    "lineas_planilla"."neto_pagar" is not null and "lineas_planilla"."costo_laboral" is not null))
);
--> statement-breakpoint
ALTER TABLE "lineas_conceptos" ADD CONSTRAINT "lineas_conceptos_linea_planilla_id_lineas_planilla_id_fk" FOREIGN KEY ("linea_planilla_id") REFERENCES "public"."lineas_planilla"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_conceptos" ADD CONSTRAINT "lineas_conceptos_concepto_id_conceptos_id_fk" FOREIGN KEY ("concepto_id") REFERENCES "public"."conceptos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_conceptos" ADD CONSTRAINT "lineas_conceptos_concepto_valor_id_conceptos_valores_id_fk" FOREIGN KEY ("concepto_valor_id") REFERENCES "public"."conceptos_valores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_planilla" ADD CONSTRAINT "lineas_planilla_planilla_id_planillas_id_fk" FOREIGN KEY ("planilla_id") REFERENCES "public"."planillas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_planilla" ADD CONSTRAINT "lineas_planilla_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_planilla" ADD CONSTRAINT "lineas_planilla_unidad_negocio_id_unidades_negocio_id_fk" FOREIGN KEY ("unidad_negocio_id") REFERENCES "public"."unidades_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_planilla" ADD CONSTRAINT "lineas_planilla_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_planilla" ADD CONSTRAINT "lineas_planilla_categoria_precio_id_categoria_precios_id_fk" FOREIGN KEY ("categoria_precio_id") REFERENCES "public"."categoria_precios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_planilla" ADD CONSTRAINT "lineas_planilla_forma_pago_id_formas_pago_id_fk" FOREIGN KEY ("forma_pago_id") REFERENCES "public"."formas_pago"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lineas_conceptos_linea" ON "lineas_conceptos" USING btree ("linea_planilla_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lineas_planilla_planilla_empleado_unico" ON "lineas_planilla" USING btree ("planilla_id","empleado_id");--> statement-breakpoint
CREATE INDEX "lineas_planilla_empleado" ON "lineas_planilla" USING btree ("empleado_id");--> statement-breakpoint
CREATE INDEX "lineas_planilla_unidad" ON "lineas_planilla" USING btree ("unidad_negocio_id");--> statement-breakpoint
CREATE INDEX "lineas_planilla_categoria" ON "lineas_planilla" USING btree ("categoria_id");--> statement-breakpoint
CREATE INDEX "lineas_planilla_precio" ON "lineas_planilla" USING btree ("categoria_precio_id");--> statement-breakpoint
ALTER TABLE public.lineas_planilla ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.lineas_conceptos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.lineas_planilla, public.lineas_conceptos
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
