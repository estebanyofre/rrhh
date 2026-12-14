-- TK-89: listado por empresa de conexiones MCP sobre la fundacion de
-- 20261213120000 y las operaciones de 20261213150000. Sin endpoint y sin
-- tocar TS: el rol de aplicacion solo ejecuta esta funcion
-- (EXECUTE para rrhh_app) y sigue sin acceso directo a las tablas
-- privadas.
--
-- Firma:
--   private.listar_conexiones_mcp_empresa()
--   RETURNS TABLE (
--     id bigint, usuario_id uuid, titular text, integracion text,
--     nombre text, tipo text, puede_conectar boolean,
--     permite_escritura boolean, permisos text[],
--     expira_en timestamptz, ultimo_uso_en timestamptz,
--     creado_en timestamptz
--   )
--
-- Contrato:
--   * Solo devuelve conexiones ACTIVAS de la empresa exacta del actor
--     (app.empresa_id numerica igual a private.empresa_activa_id(), via
--     private._empresa_mcp_exacta()) y solo si el actor es ADMIN activo
--     en esa empresa: contexto con usuario y perfil activos, membresia
--     activa y ACTIVA con perfil ADMIN activo, y cuenta no super admin.
--   * RRHH, cualquier no admin, el super admin sin membresia ADMIN y un
--     admin de otra empresa reciben cero filas (no es un error).
--   * titular es nombres + apellido del titular de cada conexion,
--     nunca su email. Nunca salen huella_clave ni client_id: la salida
--     no los declara.
--   * permisos es el arreglo de codigos concedidos a cada conexion,
--     ordenado; vacio si la conexion no tiene ninguno.
--   * Orden: creado_en desc, id desc.

CREATE OR REPLACE FUNCTION private.listar_conexiones_mcp_empresa()
RETURNS TABLE (
  id bigint,
  usuario_id uuid,
  titular text,
  integracion text,
  nombre text,
  tipo text,
  puede_conectar boolean,
  permite_escritura boolean,
  permisos text[],
  expira_en timestamptz,
  ultimo_uso_en timestamptz,
  creado_en timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    con.id,
    con.usuario_id,
    pg_catalog.btrim(u.nombres || ' ' || u.apellido),
    con.integracion,
    con.nombre,
    con.tipo::text,
    con.puede_conectar,
    con.permite_escritura,
    coalesce((
      SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
      FROM private.conexion_mcp_permisos AS cmp
      JOIN public.permisos AS p ON p.id = cmp.permiso_id
      WHERE cmp.conexion_id = con.id
    ), '{}'::text[]),
    con.expira_en,
    con.ultimo_uso_en,
    con.creado_en
  FROM private.conexiones_mcp AS con
  JOIN public.usuarios AS u ON u.id = con.usuario_id
  WHERE con.estado = 'ACTIVA'
    AND con.empresa_id = private._empresa_mcp_exacta()
    AND EXISTS (
      SELECT 1
      FROM private.contexto_usuario() AS c
      WHERE c.id = private.usuario_actual()
        AND c.perfil = 'ADMIN'
        AND c.usuario_activo AND c.perfil_activo
    )
    AND EXISTS (
      SELECT 1
      FROM public.empresa_usuarios AS m
      JOIN public.perfiles AS p
        ON p.id = m.perfil_id AND p.activo AND p.codigo = 'ADMIN'
      JOIN public.usuarios AS actor
        ON actor.id = m.usuario_id AND actor.activo
       AND NOT actor.es_super_admin
      WHERE m.empresa_id = con.empresa_id
        AND m.usuario_id = private.usuario_actual()
        AND m.activo AND m.estado = 'ACTIVA'
    )
  ORDER BY con.creado_en DESC, con.id DESC
$$;
REVOKE ALL ON FUNCTION private.listar_conexiones_mcp_empresa()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_conexiones_mcp_empresa()
  TO rrhh_app;
