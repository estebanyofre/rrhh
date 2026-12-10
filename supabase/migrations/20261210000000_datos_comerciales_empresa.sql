ALTER TABLE "empresas" ADD "nombre_fantasia" text;--> statement-breakpoint
ALTER TABLE "empresas" ADD "logo_path" text;--> statement-breakpoint
GRANT UPDATE (nombre, razon_social, cuit, nombre_fantasia, logo_path, actualizado_en) ON public.empresas TO rrhh_app;--> statement-breakpoint
-- La edición exige el mismo permiso que administrar las unidades (UC-40).
CREATE POLICY empresas_edicion ON public.empresas FOR UPDATE TO rrhh_app
  USING (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ));--> statement-breakpoint
-- El alta de la primera empresa va por función, no por grant de INSERT:
-- se permite una sola fila y el resto del sistema lo supone.
CREATE FUNCTION private.registrar_empresa(
  nombre_empresa text, razon_social_empresa text, cuit_empresa text, nombre_fantasia_empresa text
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  nueva_id bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('organizacion:administrar' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.empresas) THEN
    RETURN QUERY SELECT NULL::bigint, 'ORG-EMPRESA-YA-CONFIGURADA'::text;
    RETURN;
  END IF;

  INSERT INTO public.empresas (nombre, razon_social, cuit, nombre_fantasia)
  VALUES (
    btrim(nombre_empresa), NULLIF(btrim(razon_social_empresa), ''),
    NULLIF(btrim(cuit_empresa), ''), NULLIF(btrim(nombre_fantasia_empresa), '')
  )
  RETURNING empresas.id INTO nueva_id;
  RETURN QUERY SELECT nueva_id, NULL::text;
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.registrar_empresa(text, text, text, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_empresa(text, text, text, text) TO rrhh_app;--> statement-breakpoint
-- El logo vive en Storage; la fila de empresas guarda solo la ruta.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('empresa-logo', 'empresa-logo', false, 2097152,
        ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false,
  file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
