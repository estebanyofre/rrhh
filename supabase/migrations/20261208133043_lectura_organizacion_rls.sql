CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO rrhh_app;

-- app.usuario_id es contexto afirmado por el servidor, no autentica por sí solo.
-- La comparación textual rechaza valores inválidos sin convertirlos a UUID.
CREATE FUNCTION private.usuario_activo()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios AS u
    JOIN public.perfiles AS p ON p.id = u.perfil_id
    WHERE u.id::text = pg_catalog.current_setting('app.usuario_id', true)
      AND u.activo AND p.activo
  )
$$;
REVOKE ALL ON FUNCTION private.usuario_activo() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.usuario_activo() TO rrhh_app;

GRANT SELECT ON public.empresas, public.unidades_negocio TO rrhh_app;
CREATE POLICY empresas_lectura ON public.empresas FOR SELECT TO rrhh_app
  USING ((SELECT private.usuario_activo()));
CREATE POLICY unidades_negocio_lectura ON public.unidades_negocio FOR SELECT TO rrhh_app
  USING ((SELECT private.usuario_activo()));
