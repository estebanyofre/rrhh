CREATE TABLE "empleado_documentos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_documentos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"titulo" text NOT NULL,
	"tipo_documento" text,
	"storage_path" text NOT NULL,
	"nombre_archivo" text NOT NULL,
	"mime_type" text NOT NULL,
	"tamano_bytes" integer NOT NULL,
	"subido_por" uuid,
	CONSTRAINT "empleado_documentos_storage_path_unique" UNIQUE("storage_path"),
	CONSTRAINT "empleado_documentos_tamano_valido" CHECK ("empleado_documentos"."tamano_bytes" between 1 and 10485760)
);
--> statement-breakpoint
ALTER TABLE "empleado_documentos" ADD CONSTRAINT "empleado_documentos_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_documentos" ADD CONSTRAINT "empleado_documentos_subido_por_usuarios_id_fk" FOREIGN KEY ("subido_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE public.empleado_documentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.empleado_documentos FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('legajo-documentos', 'legajo-documentos', false, 10485760,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false,
  file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE FUNCTION private.validar_adjuntar_documento_legajo(objetivo bigint)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.empleados e
    WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  ) THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.guardar_documento_legajo(objetivo bigint, ruta text, nombre text, mime text, bytes integer)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  error_acceso text := private.validar_adjuntar_documento_legajo(objetivo);
BEGIN
  IF error_acceso IS NOT NULL THEN RETURN error_acceso; END IF;
  IF ruta IS NULL OR ruta !~ ('^' || objetivo::text || '/[a-f0-9-]{36}$')
     OR NULLIF(btrim(nombre), '') IS NULL OR mime IS NULL
     OR mime NOT IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
     OR bytes IS NULL OR bytes NOT BETWEEN 1 AND 10485760
  THEN RETURN 'EMP-DOCUMENTO-ARCHIVO-INVALIDO'; END IF;

  INSERT INTO public.empleado_documentos
    (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
  VALUES (objetivo, nombre, ruta, nombre, mime, bytes, current_setting('app.usuario_id', true)::uuid);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.validar_adjuntar_documento_legajo(bigint),
  private.guardar_documento_legajo(bigint, text, text, text, integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.validar_adjuntar_documento_legajo(bigint),
  private.guardar_documento_legajo(bigint, text, text, text, integer) TO rrhh_app;
