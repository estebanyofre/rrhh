-- TK-41 (UC-60, RN-AUT-15): correo del miembro de la empresa activa para
-- generar un enlace de recuperacion de contrasena. La aplicacion nunca
-- recibe el correo desde el formulario: lo resuelve esta funcion, que
-- vuelve a comprobar operador activo con usuarios:administrar y perfil
-- ADMIN o RRHH (mismo criterio que private.listar_usuarios()).
-- Devuelve NULL si el operador no puede o el objetivo no es miembro de la
-- empresa activa; la membresia inactiva o pendiente del objetivo tambien
-- resuelve (cambiar la clave no la activa ni la acepta: RN-AUT-15).

CREATE OR REPLACE FUNCTION private.correo_para_recuperacion(objetivo uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.email
  FROM public.usuarios AS u
  JOIN public.empresa_usuarios AS m
    ON m.usuario_id = u.id AND m.empresa_id = private.empresa_activa_id()
  WHERE u.id = objetivo
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS operador
      WHERE operador.usuario_activo AND operador.perfil_activo
        AND operador.perfil IN ('ADMIN', 'RRHH')
        AND 'usuarios:administrar' = ANY(operador.permisos)
    )
$$;
REVOKE ALL ON FUNCTION private.correo_para_recuperacion(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.correo_para_recuperacion(uuid) TO rrhh_app;
