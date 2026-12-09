CREATE TABLE "falta_adjuntos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "falta_adjuntos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"falta_id" bigint NOT NULL,
	"storage_path" text NOT NULL,
	"nombre_archivo" text NOT NULL,
	"mime_type" text NOT NULL,
	"tamano_bytes" integer NOT NULL,
	"subido_por" uuid,
	CONSTRAINT "falta_adjuntos_storage_path_unique" UNIQUE("storage_path"),
	CONSTRAINT "falta_adjuntos_tamano_valido" CHECK ("falta_adjuntos"."tamano_bytes" between 1 and 10485760)
);
--> statement-breakpoint
ALTER TABLE "falta_adjuntos" ADD CONSTRAINT "falta_adjuntos_falta_id_faltas_id_fk" FOREIGN KEY ("falta_id") REFERENCES "public"."faltas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "falta_adjuntos" ADD CONSTRAINT "falta_adjuntos_subido_por_usuarios_id_fk" FOREIGN KEY ("subido_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "falta_adjuntos_falta" ON "falta_adjuntos" USING btree ("falta_id");
ALTER TABLE public.falta_adjuntos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.falta_adjuntos FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('certificados-faltas', 'certificados-faltas', false, 10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE FUNCTION private.falta_propia_para_justificar(objetivo bigint)
RETURNS TABLE ("exigeCertificado" boolean, estado text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT t.exige_certificado, f.estado_justificacion::text
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
  CROSS JOIN private.contexto_usuario() actor
  WHERE f.id = objetivo AND e.usuario_id = actor.id AND actor.usuario_activo AND actor.perfil_activo
    AND 'faltas:justificar' = ANY(actor.permisos)
$$;

CREATE FUNCTION private.justificar_falta(objetivo bigint, texto text, ruta text DEFAULT NULL,
  nombre text DEFAULT NULL, mime text DEFAULT NULL, bytes integer DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  falta record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR NOT ('faltas:justificar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  SELECT f.estado_justificacion, t.exige_certificado INTO falta
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
  WHERE f.id = objetivo AND e.usuario_id = actor.id
  FOR UPDATE OF f FOR SHARE OF e, t;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  IF falta.estado_justificacion NOT IN ('SIN_JUSTIFICAR', 'RECHAZADA') THEN RETURN 'FAL-TRANSICION-INVALIDA'; END IF;
  IF NULLIF(btrim(texto), '') IS NULL OR (falta.exige_certificado AND ruta IS NULL) THEN
    RETURN 'FAL-JUSTIFICACION-INCOMPLETA';
  END IF;
  IF ruta IS NOT NULL THEN
    IF ruta !~ ('^' || objetivo::text || '/[a-f0-9-]{36}$') OR NULLIF(btrim(nombre), '') IS NULL
      OR mime IS NULL OR mime NOT IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
      OR bytes IS NULL OR bytes NOT BETWEEN 1 AND 10485760
      OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'certificados-faltas' AND o.name = ruta)
    THEN RETURN 'FAL-JUSTIFICACION-INCOMPLETA'; END IF;
    INSERT INTO public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
    VALUES (objetivo, ruta, nombre, mime, bytes, actor.id);
  END IF;
  UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION', justificacion = btrim(texto),
    motivo_rechazo = NULL, revisada_por = NULL, revisada_en = NULL WHERE id = objetivo;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.falta_propia_para_justificar(bigint),
  private.justificar_falta(bigint, text, text, text, text, integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.falta_propia_para_justificar(bigint),
  private.justificar_falta(bigint, text, text, text, text, integer) TO rrhh_app;
