CREATE TABLE "grupos_vacacionales" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "grupos_vacacionales_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"nombre" text NOT NULL,
	"minimo_personas" smallint NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "grupos_vacacionales_minimo_valido" CHECK ("grupos_vacacionales"."minimo_personas" >= 1 and "grupos_vacacionales"."minimo_personas" <= 99),
	CONSTRAINT "grupos_vacacionales_nombre_no_vacio" CHECK (btrim("grupos_vacacionales"."nombre") <> '')
);--> statement-breakpoint
ALTER TABLE "grupos_vacacionales" ADD CONSTRAINT "grupos_vacacionales_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "grupos_vacacionales_nombre_unico" ON "grupos_vacacionales" USING btree ("empresa_id","nombre");--> statement-breakpoint
CREATE INDEX "grupos_vacacionales_empresa_idx" ON "grupos_vacacionales" USING btree ("empresa_id","activo");--> statement-breakpoint
CREATE TABLE "miembros_grupo_vacacionales" (
	"grupo_id" bigint NOT NULL,
	"empleado_id" bigint NOT NULL,
	CONSTRAINT "miembros_grupo_vacacionales_grupo_id_grupos_vacacionales_id_fk" FOREIGN KEY ("grupo_id") REFERENCES "public"."grupos_vacacionales"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "miembros_grupo_vacacionales_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action
);--> statement-breakpoint
CREATE INDEX "miembros_grupo_vacacionales_grupo_idx" ON "miembros_grupo_vacacionales" USING btree ("grupo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "miembros_grupo_vacacionales_unico" ON "miembros_grupo_vacacionales" USING btree ("grupo_id","empleado_id");--> statement-breakpoint
ALTER TABLE public.grupos_vacacionales ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.miembros_grupo_vacacionales ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.grupos_vacacionales, public.miembros_grupo_vacacionales FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
