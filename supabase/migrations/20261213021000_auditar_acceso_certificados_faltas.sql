CREATE FUNCTION private.certificado_falta_para_enlace(objetivo bigint, adjunto bigint, descargar boolean)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  WITH autorizado AS (
    SELECT a.id, a.storage_path, a.nombre_archivo
    FROM public.falta_adjuntos a
    WHERE a.falta_id = objetivo AND a.id = adjunto
      AND private.puede_leer_certificados_falta(objetivo)
  ), registrado AS (
    INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_nuevos)
    SELECT pg_catalog.current_setting('app.usuario_id')::uuid, 'SOLICITAR_ACCESO', 'falta_adjuntos', id,
      pg_catalog.jsonb_build_object(
        'empresa_id', private.empresa_activa_id(),
        'modo', CASE descargar WHEN true THEN 'DESCARGA' WHEN false THEN 'VISTA_PREVIA' ELSE 'SIN_ESPECIFICAR' END
      )
    FROM autorizado
    RETURNING entidad_id
  )
  SELECT a.storage_path, a.nombre_archivo
  FROM autorizado a JOIN registrado r ON r.entidad_id = a.id
$$;

REVOKE ALL ON FUNCTION private.certificado_falta_para_enlace(bigint, bigint, boolean)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.certificado_falta_para_enlace(bigint, bigint, boolean) TO rrhh_app;

-- Compatibilidad con el servidor anterior durante el despliegue.
CREATE OR REPLACE FUNCTION private.certificado_falta_para_enlace(objetivo bigint, adjunto bigint)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT * FROM private.certificado_falta_para_enlace(objetivo, adjunto, NULL::boolean)
$$;
