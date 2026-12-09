CREATE FUNCTION private.puede_consultar_documentos_legajo(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.empleados e CROSS JOIN private.contexto_usuario() actor
    WHERE e.id = objetivo AND actor.usuario_activo AND actor.perfil_activo
      AND 'personal:leer' = ANY(actor.permisos)
      AND (
        e.usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid
        OR ('personal:escribir' = ANY(actor.permisos) AND private.puede_leer_empleado(e.id, e.usuario_id))
      )
  )
$$;

CREATE FUNCTION private.listar_documentos_legajo(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN private.puede_consultar_documentos_legajo(objetivo) THEN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', id::text, 'nombre', nombre_archivo) ORDER BY id DESC)
    FROM public.empleado_documentos WHERE empleado_id = objetivo
  ), '[]'::jsonb) END
$$;

CREATE OR REPLACE FUNCTION private.documento_legajo_para_descarga(objetivo bigint, documento bigint)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT d.storage_path, d.nombre_archivo FROM public.empleado_documentos d
  WHERE d.empleado_id = objetivo AND d.id = documento
    AND private.puede_consultar_documentos_legajo(objetivo)
$$;

REVOKE ALL ON FUNCTION private.puede_consultar_documentos_legajo(bigint), private.listar_documentos_legajo(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.listar_documentos_legajo(bigint) TO rrhh_app;
