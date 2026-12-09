CREATE TABLE "faltas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "faltas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"tipo_falta_id" bigint NOT NULL,
	"fecha_desde" date NOT NULL,
	"fecha_hasta" date NOT NULL,
	"estado_justificacion" "estado_justificacion" DEFAULT 'SIN_JUSTIFICAR' NOT NULL,
	"justificacion" text,
	"observaciones" text,
	"revisada_por" uuid,
	"revisada_en" timestamp with time zone,
	"motivo_rechazo" text,
	CONSTRAINT "faltas_fechas_validas" CHECK ("faltas"."fecha_hasta" >= "faltas"."fecha_desde"),
	CONSTRAINT "faltas_justificacion_presente" CHECK ("faltas"."estado_justificacion" = 'SIN_JUSTIFICAR' or "faltas"."justificacion" is not null),
	CONSTRAINT "faltas_motivo_rechazo" CHECK (("faltas"."estado_justificacion" = 'RECHAZADA') = ("faltas"."motivo_rechazo" is not null))
);
--> statement-breakpoint
ALTER TABLE "faltas" ADD CONSTRAINT "faltas_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faltas" ADD CONSTRAINT "faltas_tipo_falta_id_tipos_falta_id_fk" FOREIGN KEY ("tipo_falta_id") REFERENCES "public"."tipos_falta"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faltas" ADD CONSTRAINT "faltas_revisada_por_usuarios_id_fk" FOREIGN KEY ("revisada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "faltas_empleado_fecha" ON "faltas" USING btree ("empleado_id","fecha_desde");--> statement-breakpoint
CREATE INDEX "faltas_estado" ON "faltas" USING btree ("estado_justificacion");
ALTER TABLE public.faltas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.faltas FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

ALTER TABLE public.faltas ADD CONSTRAINT faltas_sin_solape
  EXCLUDE USING gist (empleado_id WITH =, daterange(fecha_desde, fecha_hasta, '[]') WITH &&);

CREATE FUNCTION private.registrar_falta(objetivo bigint, tipo bigint, desde date, hasta date)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR NOT ('faltas:registrar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF desde IS NULL OR hasta IS NULL OR NOT isfinite(desde) OR NOT isfinite(hasta)
    OR hasta < desde OR desde > hoy THEN RETURN 'FAL-FECHAS-INVALIDAS'; END IF;

  SELECT e.fecha_ingreso, e.fecha_egreso, f.empresa_id INTO empleado
  FROM public.empleados e JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
  WHERE e.id = objetivo FOR SHARE OF e;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  -- El permiso de lectura del legajo propio no amplía el alcance de escritura del jefe.
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u WHERE u.empleado_id = objetivo
      AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  ) THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  IF desde < empleado.fecha_ingreso OR hasta > empleado.fecha_egreso THEN RETURN 'FAL-EMPLEADO-INACTIVO'; END IF;
  PERFORM 1 FROM public.tipos_falta t WHERE t.id = tipo AND t.empresa_id = empleado.empresa_id AND t.activo FOR SHARE;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
  VALUES (objetivo, tipo, desde, hasta);
  RETURN NULL;
EXCEPTION WHEN exclusion_violation THEN RETURN 'FAL-SOLAPADA';
END;
$$;

REVOKE ALL ON FUNCTION private.registrar_falta(bigint, bigint, date, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_falta(bigint, bigint, date, date) TO rrhh_app;
