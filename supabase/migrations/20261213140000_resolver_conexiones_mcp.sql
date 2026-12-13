-- TK-85: resolución mínima de una conexión MCP por su credencial exacta.
--
-- Dos funciones privadas con EXECUTE solo para rrhh_app; ninguna tabla
-- privada ni auth.sessions se expone directamente. Devuelven a lo sumo
-- una fila (sin mutar nada: ultimo_uso_en queda para la auditoría por
-- operación) con la conexión encontrada por la credencial exacta, su
-- titular y empresa exactos, el arreglo de permisos concedidos a esa
-- conexión (la intersección con los permisos actuales del titular la
-- hace la capa de aplicación, no esta búsqueda), la escritura explícita,
-- el vencimiento y si la evidencia fotografió un doble factor.
--
-- Contrato para el adaptador:
--   * La verificación JOSE del token OAuth (firma, emisor, audiencia,
--     expiración y claims) se hace ANTES de invocar la variante OAuth;
--     esta SQL no valida el token ni reclama hacerlo: recibe el
--     usuario, el cliente y la sesión ya verificados y los contrasta
--     contra la conexión y contra auth.sessions.
--   * Ambas variantes exigen private.evidencia_sesion_web_mcp_vigente
--     de esa misma conexión, así que una conexión revocada, vencida,
--     sin permiso de conexión o con cuenta/perfil/membresía/empresa
--     inactivos, o cuya evidencia perdió sus anclas de doble factor,
--     no resuelve ninguna fila.
--   * La variante OAuth exige además la fila exacta en auth.sessions
--     del token OAuth: mismo usuario, mismo oauth_client_id y sesión
--     no vencida. oauth_client_id es uuid y el cliente llega como
--     texto: se compara textual y completo (sin truncar ni recortar),
--     contra la conexión y contra la sesión. Esa sesión es distinta
--     de la sesión web de origen de la evidencia: el logout web no la
--     elimina ni la invalida, y una sesión web (oauth_client_id nulo)
--     nunca sirve como sesión del token OAuth.
--   * evidencia_tenia_factor sale de la misma fila de evidencia que
--     se exige vigente: el lector de contexto la compara con
--     contexto.tieneDobleFactor del titular y no marca la sesión como
--     verificada si enroló el doble factor mientras se resolvía el
--     actor (la evidencia sin factor deja de ser vigente al enrolar).
--   * Una huella o un cliente inexistentes, nulos o solo prefijo no
--     resuelven ninguna fila: la comparación es exacta.

CREATE OR REPLACE FUNCTION private.resolver_conexion_mcp_clave(
  p_huella text
)
RETURNS TABLE (
  id bigint,
  usuario_id uuid,
  empresa_id bigint,
  tipo text,
  permisos text[],
  permite_escritura boolean,
  expira_en timestamptz,
  evidencia_tenia_factor boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    con.id,
    con.usuario_id,
    con.empresa_id,
    con.tipo::text,
    COALESCE(
      (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
       FROM private.conexion_mcp_permisos AS cmp
       JOIN public.permisos AS p ON p.id = cmp.permiso_id
       WHERE cmp.conexion_id = con.id),
      '{}'::text[]
    ),
    con.permite_escritura,
    con.expira_en,
    ev.tenia_doble_factor
  FROM private.conexiones_mcp AS con
  JOIN private.evidencia_sesion_web_mcp AS ev
    ON ev.conexion_id = con.id
   AND ev.usuario_id = con.usuario_id
   AND ev.empresa_id = con.empresa_id
  WHERE con.tipo = 'CLAVE'
    AND con.estado = 'ACTIVA'
    AND con.huella_clave = p_huella
    AND private.evidencia_sesion_web_mcp_vigente(con.id);
$$;
REVOKE ALL ON FUNCTION private.resolver_conexion_mcp_clave(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.resolver_conexion_mcp_clave(text)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.resolver_conexion_mcp_oauth(
  p_usuario uuid,
  p_cliente text,
  p_sesion uuid
)
RETURNS TABLE (
  id bigint,
  usuario_id uuid,
  empresa_id bigint,
  tipo text,
  permisos text[],
  permite_escritura boolean,
  expira_en timestamptz,
  evidencia_tenia_factor boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    con.id,
    con.usuario_id,
    con.empresa_id,
    con.tipo::text,
    COALESCE(
      (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
       FROM private.conexion_mcp_permisos AS cmp
       JOIN public.permisos AS p ON p.id = cmp.permiso_id
       WHERE cmp.conexion_id = con.id),
      '{}'::text[]
    ),
    con.permite_escritura,
    con.expira_en,
    ev.tenia_doble_factor
  FROM private.conexiones_mcp AS con
  JOIN private.evidencia_sesion_web_mcp AS ev
    ON ev.conexion_id = con.id
   AND ev.usuario_id = con.usuario_id
   AND ev.empresa_id = con.empresa_id
  WHERE con.tipo = 'OAUTH'
    AND con.estado = 'ACTIVA'
    AND con.usuario_id = p_usuario
    AND con.client_id = p_cliente
    AND EXISTS (
      SELECT 1
      FROM auth.sessions AS s
      WHERE s.id = p_sesion
        AND s.user_id = p_usuario
        AND s.oauth_client_id::text = p_cliente
        AND (s.not_after IS NULL OR s.not_after > pg_catalog.statement_timestamp())
    )
    AND private.evidencia_sesion_web_mcp_vigente(con.id);
$$;
REVOKE ALL ON FUNCTION private.resolver_conexion_mcp_oauth(uuid, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.resolver_conexion_mcp_oauth(uuid, text, uuid)
  TO rrhh_app;
