CREATE TABLE "empresas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empresas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"nombre" text NOT NULL,
	"razon_social" text,
	"cuit" text,
	"base_dias_mes" smallint DEFAULT 30 NOT NULL,
	"umbral_grupo_kpi" smallint DEFAULT 3 NOT NULL,
	"umbral_sanciones_riesgo" smallint DEFAULT 3 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "empresas_base_dias_mes_rango" CHECK ("empresas"."base_dias_mes" between 28 and 31),
	CONSTRAINT "empresas_umbral_grupo_kpi_rango" CHECK ("empresas"."umbral_grupo_kpi" between 1 and 100),
	CONSTRAINT "empresas_umbral_sanciones_riesgo_rango" CHECK ("empresas"."umbral_sanciones_riesgo" between 1 and 100),
	CONSTRAINT "empresas_cuit_formato" CHECK ("empresas"."cuit" is null or "empresas"."cuit" ~ '^[0-9]{11}$')
);
--> statement-breakpoint
CREATE TABLE "unidades_negocio" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "unidades_negocio_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unidades_negocio_codigo_no_vacio" CHECK ("unidades_negocio"."codigo" <> ''),
	CONSTRAINT "unidades_negocio_nombre_no_vacio" CHECK ("unidades_negocio"."nombre" <> '')
);
--> statement-breakpoint
ALTER TABLE "unidades_negocio" ADD CONSTRAINT "unidades_negocio_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unidades_negocio_empresa_codigo_unico" ON "unidades_negocio" USING btree ("empresa_id","codigo");
--> statement-breakpoint
-- Cerrado por defecto hasta implementar la identidad y las políticas completas.
ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unidades_negocio ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.empresas, public.unidades_negocio FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.empresas_id_seq, public.unidades_negocio_id_seq FROM PUBLIC, anon, authenticated, service_role;
