-- TK-32 · Logs detallados de error en servidor (LOG-01 a LOG-05).
-- Tabla de diagnóstico técnico, no auditoría de negocio: guarda el JSON ya
-- redactado de cada error del servidor cuando LOG_DESTINO=base. La aplicación
-- (rrhh_app) solo puede INSERTAR; no hay lectura desde la aplicación (ADR 0014).

CREATE TABLE "public"."logs_aplicacion" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "creado_en" timestamp with time zone NOT NULL DEFAULT now(),
  "nivel" text NOT NULL,
  "operacion" text NOT NULL,
  "request_id" text,
  "codigo" text,
  "contexto" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "detalle" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT "logs_aplicacion_nivel_valido" CHECK ("nivel" IN ('debug', 'info', 'warn', 'error'))
);

CREATE INDEX "logs_aplicacion_creado_en_idx" ON "public"."logs_aplicacion" USING btree ("creado_en");
CREATE INDEX "logs_aplicacion_request_id_idx" ON "public"."logs_aplicacion" USING btree ("request_id") WHERE "request_id" IS NOT NULL;

COMMENT ON TABLE "public"."logs_aplicacion" IS 'Errores del servidor ya redactados (LOG_DESTINO=base). Sin lectura desde la aplicación.';

ALTER TABLE "public"."logs_aplicacion" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."logs_aplicacion" FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON SEQUENCE "public"."logs_aplicacion_id_seq" FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

GRANT INSERT ON TABLE "public"."logs_aplicacion" TO rrhh_app;
GRANT USAGE, SELECT ON SEQUENCE "public"."logs_aplicacion_id_seq" TO rrhh_app;

CREATE POLICY "logs_aplicacion_insert" ON "public"."logs_aplicacion"
  FOR INSERT TO rrhh_app WITH CHECK (true);
