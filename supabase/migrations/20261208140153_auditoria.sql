CREATE TABLE "auditoria_eventos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auditoria_eventos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"usuario_id" uuid,
	"accion" text NOT NULL,
	"entidad" text NOT NULL,
	"entidad_id" bigint,
	"datos_anteriores" jsonb,
	"datos_nuevos" jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "auditoria_eventos_entidad_idx" ON "auditoria_eventos" USING btree ("entidad","entidad_id");--> statement-breakpoint
CREATE INDEX "auditoria_eventos_usuario_idx" ON "auditoria_eventos" USING btree ("usuario_id","creado_en");