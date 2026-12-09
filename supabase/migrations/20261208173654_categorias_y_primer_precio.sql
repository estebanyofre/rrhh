CREATE TABLE "categoria_precios" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "categoria_precios_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"categoria_id" bigint NOT NULL,
	"importe" numeric(12, 2) NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	"motivo" text,
	CONSTRAINT "categoria_precios_importe_positivo" CHECK ("categoria_precios"."importe" > 0 and "categoria_precios"."importe" <> 'NaN'::numeric),
	CONSTRAINT "categoria_precios_desde_primer_dia" CHECK (extract(day from "categoria_precios"."vigente_desde") = 1),
	CONSTRAINT "categoria_precios_rango_valido" CHECK ("categoria_precios"."vigente_hasta" is null or "categoria_precios"."vigente_hasta" >= "categoria_precios"."vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "categorias_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"modalidad" "modalidad_categoria" NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"observaciones" text,
	CONSTRAINT "categorias_codigo_no_vacio" CHECK (btrim("categorias"."codigo") <> ''),
	CONSTRAINT "categorias_nombre_no_vacio" CHECK (btrim("categorias"."nombre") <> '')
);
--> statement-breakpoint
ALTER TABLE "categoria_precios" ADD CONSTRAINT "categoria_precios_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categoria_precios_unico_vigente" ON "categoria_precios" USING btree ("categoria_id") WHERE "categoria_precios"."vigente_hasta" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "categorias_empresa_codigo_unico" ON "categorias" USING btree ("empresa_id","codigo");
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categoria_precios ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.categorias, public.categoria_precios FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.categorias_id_seq, public.categoria_precios_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.categorias, public.categoria_precios TO rrhh_app;
GRANT INSERT (empresa_id, codigo, nombre, modalidad) ON public.categorias TO rrhh_app;
GRANT INSERT (categoria_id, importe, vigente_desde) ON public.categoria_precios TO rrhh_app;

CREATE POLICY categorias_consulta ON public.categorias FOR SELECT TO rrhh_app
  USING ((SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )));
CREATE POLICY categorias_alta ON public.categorias FOR INSERT TO rrhh_app
  WITH CHECK ((SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )));
CREATE POLICY categoria_precios_consulta ON public.categoria_precios FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.categorias AS c WHERE c.id = categoria_precios.categoria_id));
CREATE POLICY categoria_precios_alta ON public.categoria_precios FOR INSERT TO rrhh_app
  WITH CHECK (EXISTS (SELECT 1 FROM public.categorias AS c WHERE c.id = categoria_precios.categoria_id));

ALTER TABLE public.categoria_precios ADD CONSTRAINT categoria_precios_sin_solapamiento
  EXCLUDE USING gist (categoria_id WITH =, daterange(vigente_desde, vigente_hasta, '[]') WITH &&);
