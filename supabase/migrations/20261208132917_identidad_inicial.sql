CREATE TABLE "perfil_permisos" (
	"perfil_id" bigint NOT NULL,
	"permiso_id" bigint NOT NULL,
	CONSTRAINT "perfil_permisos_pk" PRIMARY KEY("perfil_id","permiso_id")
);
--> statement-breakpoint
CREATE TABLE "perfiles" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "perfiles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text,
	"es_sistema" boolean DEFAULT false NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permisos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "permisos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"codigo" text NOT NULL,
	"modulo" text NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuario_unidad_negocio" (
	"usuario_id" uuid NOT NULL,
	"unidad_negocio_id" bigint NOT NULL,
	CONSTRAINT "usuario_unidad_negocio_pk" PRIMARY KEY("usuario_id","unidad_negocio_id")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY NOT NULL,
	"apellido" text DEFAULT '' NOT NULL,
	"nombres" text DEFAULT '' NOT NULL,
	"email" text NOT NULL,
	"perfil_id" bigint NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"ultimo_acceso_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "perfil_permisos" ADD CONSTRAINT "perfil_permisos_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perfil_permisos" ADD CONSTRAINT "perfil_permisos_permiso_id_permisos_id_fk" FOREIGN KEY ("permiso_id") REFERENCES "public"."permisos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_unidad_negocio" ADD CONSTRAINT "usuario_unidad_negocio_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_unidad_negocio" ADD CONSTRAINT "usuario_unidad_negocio_unidad_negocio_id_unidades_negocio_id_fk" FOREIGN KEY ("unidad_negocio_id") REFERENCES "public"."unidades_negocio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_perfil_id_perfiles_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "perfil_permisos_permiso_idx" ON "perfil_permisos" USING btree ("permiso_id");--> statement-breakpoint
CREATE UNIQUE INDEX "perfiles_codigo_unico" ON "perfiles" USING btree ("codigo");--> statement-breakpoint
CREATE UNIQUE INDEX "permisos_codigo_unico" ON "permisos" USING btree ("codigo");--> statement-breakpoint
CREATE INDEX "usuario_unidad_negocio_unidad_idx" ON "usuario_unidad_negocio" USING btree ("unidad_negocio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_email_unico" ON "usuarios" USING btree ("email");--> statement-breakpoint
CREATE INDEX "usuarios_perfil_idx" ON "usuarios" USING btree ("perfil_id");
--> statement-breakpoint
ALTER TABLE public.usuarios ADD CONSTRAINT usuarios_auth_fk
  FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfil_permisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario_unidad_negocio ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.perfiles, public.permisos, public.perfil_permisos,
  public.usuarios, public.usuario_unidad_negocio
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.perfiles_id_seq, public.permisos_id_seq
  FROM PUBLIC, anon, authenticated, service_role;
