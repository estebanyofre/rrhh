-- TK-85: fundacion privada de conexiones MCP por usuario, empresa e
-- integracion. Solo quedan las tablas de `private` y el hook de token:
-- sin CRUD publicado para rrhh_app/anon/authenticated (la autorizacion
-- y las funciones de conexion son una etapa posterior en TS/SQL) y SIN
-- autoactivar el hook. Activarlo sera un paso explicito y posterior:
--   1) INSERT en private.configuracion_mcp con la aud canonica del
--      unico recurso MCP, y
--   2) [auth.hook.custom_access_token] enabled=true con
--      uri = "pg-functions://postgres/private/custom_access_token_hook"
-- Hasta entonces esta migracion no cambia ningun JWT emitido.
--
-- Contrato de la fundacion:
--   * Una conexion pertenece a UN usuario y UNA empresa: la FK compuesta
--     (empresa_id, usuario_id) exige una membresia real en esa empresa.
--   * Tipos OAUTH y CLAVE. OAUTH se identifica por client_id y no guarda
--     huella; CLAVE guarda solo la huella SHA-256 hexadecimal de la
--     clave (64 caracteres) y nunca el secreto en claro ni client_id.
--   * Permiso de conexion (puede_conectar) y escritura
--     (permite_escritura) son explicitos y nacen en false; la escritura
--     exige el permiso de conexion.
--   * Una CLAVE con escritura vence obligatoriamente (expira_en); una
--     CLAVE de solo lectura puede no tener vencimiento.
--   * Estado ACTIVA/REVOCADA, con revocado_en solo si esta REVOCADA.
--   * A lo sumo UN par activo (usuario_id, client_id) entre todas las
--     empresas: ese par resuelve la empresa de la conexion sin
--     ambiguedad. A lo sumo una huella CLAVE activa repetida.
--   * private.configuracion_mcp guarda UN solo valor explicito: la aud
--     canonica. Parte vacia a proposito.

CREATE TYPE private.tipo_conexion_mcp AS ENUM ('OAUTH', 'CLAVE');
CREATE TYPE private.estado_conexion_mcp AS ENUM ('ACTIVA', 'REVOCADA');

CREATE TABLE private.configuracion_mcp (
  id smallint NOT NULL,
  audiencia_mcp text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT statement_timestamp(),
  actualizado_en timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT configuracion_mcp_fila_unica CHECK (id = 1),
  CONSTRAINT configuracion_mcp_audiencia_no_vacia
    CHECK (pg_catalog.btrim(audiencia_mcp) <> ''),
  CONSTRAINT configuracion_mcp_pk PRIMARY KEY (id)
);
ALTER TABLE private.configuracion_mcp ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.configuracion_mcp
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TABLE private.conexiones_mcp (
  id bigint GENERATED ALWAYS AS IDENTITY,
  empresa_id bigint NOT NULL,
  usuario_id uuid NOT NULL,
  integracion text NOT NULL,
  nombre text NOT NULL,
  tipo private.tipo_conexion_mcp NOT NULL,
  estado private.estado_conexion_mcp NOT NULL DEFAULT 'ACTIVA',
  puede_conectar boolean NOT NULL DEFAULT false,
  permite_escritura boolean NOT NULL DEFAULT false,
  client_id text,
  huella_clave text,
  expira_en timestamptz,
  revocado_en timestamptz,
  ultimo_uso_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT statement_timestamp(),
  actualizado_en timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT conexiones_mcp_pk PRIMARY KEY (id),
  CONSTRAINT conexiones_mcp_membresia_fk
    FOREIGN KEY (empresa_id, usuario_id)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT conexiones_mcp_integracion_no_vacia
    CHECK (pg_catalog.btrim(integracion) <> ''),
  CONSTRAINT conexiones_mcp_nombre_no_vacio
    CHECK (pg_catalog.btrim(nombre) <> ''),
  CONSTRAINT conexiones_mcp_identificador_segun_tipo CHECK (
    (tipo = 'OAUTH'
      AND client_id IS NOT NULL AND pg_catalog.btrim(client_id) <> ''
      AND huella_clave IS NULL)
    OR
    (tipo = 'CLAVE'
      AND huella_clave IS NOT NULL AND pg_catalog.btrim(huella_clave) <> ''
      AND client_id IS NULL)
  ),
  CONSTRAINT conexiones_mcp_huella_formato CHECK (
    huella_clave IS NULL OR huella_clave ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT conexiones_mcp_clave_escritura_vence CHECK (
    tipo <> 'CLAVE' OR NOT permite_escritura OR expira_en IS NOT NULL
  ),
  CONSTRAINT conexiones_mcp_escritura_implica_conexion CHECK (
    NOT permite_escritura OR puede_conectar
  ),
  CONSTRAINT conexiones_mcp_estado_revocado_coherente CHECK (
    (estado = 'REVOCADA') = (revocado_en IS NOT NULL)
  )
);
CREATE UNIQUE INDEX conexiones_mcp_par_activo_unico
  ON private.conexiones_mcp (usuario_id, client_id)
  WHERE estado = 'ACTIVA' AND tipo = 'OAUTH' AND client_id IS NOT NULL;
CREATE UNIQUE INDEX conexiones_mcp_huella_activa_unica
  ON private.conexiones_mcp (huella_clave)
  WHERE estado = 'ACTIVA' AND huella_clave IS NOT NULL;
CREATE INDEX conexiones_mcp_usuario_empresa_idx
  ON private.conexiones_mcp (usuario_id, empresa_id, creado_en DESC);
ALTER TABLE private.conexiones_mcp ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.conexiones_mcp
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TABLE private.conexion_mcp_permisos (
  conexion_id bigint NOT NULL REFERENCES private.conexiones_mcp (id) ON DELETE CASCADE,
  permiso_id bigint NOT NULL REFERENCES public.permisos (id) ON DELETE CASCADE,
  PRIMARY KEY (conexion_id, permiso_id)
);
CREATE INDEX conexion_mcp_permisos_permiso_idx ON private.conexion_mcp_permisos (permiso_id);
ALTER TABLE private.conexion_mcp_permisos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.conexion_mcp_permisos
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Custom Access Token Hook para el recurso MCP (todavia NO activado).
-- Un client_id no identifica de por si un cliente de este MCP. Si no
-- hay conexion elegible, conserva el evento: no concede audiencia MCP
-- y permite que otros flujos web/OAuth sigan emitiendo sus tokens.
-- Solo para un par activo (usuario, client_id) ya autorizado reemplaza
-- `claims.aud` por el unico valor de private.configuracion_mcp,
-- verificando en el mismo paso usuario activo, membresia activa
-- (activo y estado ACTIVA) de la empresa de la conexion, empresa activa
-- y conexion vigente con permiso de conexion. No escribe nada y no
-- devuelve la empresa en el JWT: la etapa siguiente resuelve la
-- empresa desde la conexion, nunca desde un claim del cliente.
CREATE OR REPLACE FUNCTION private.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_claims jsonb := event -> 'claims';
  v_usuario uuid;
  v_sub uuid;
  v_cliente text;
  v_audiencia text;
  v_pares bigint;
  v_error jsonb := pg_catalog.jsonb_build_object(
    'error',
    pg_catalog.jsonb_build_object('http_code', 403, 'message', 'MCP-CONEXION-NO-AUTORIZADA')
  );
BEGIN
  IF event IS NULL
     OR pg_catalog.jsonb_typeof(event) <> 'object'
     OR v_claims IS NULL
     OR pg_catalog.jsonb_typeof(v_claims) <> 'object' THEN
    RETURN v_error;
  END IF;

  -- Web / sin conexion: sin cambios, ni siquiera si falta configuracion.
  IF NOT (v_claims ? 'client_id')
     OR pg_catalog.jsonb_typeof(v_claims -> 'client_id') = 'null' THEN
    RETURN event;
  END IF;
  IF pg_catalog.jsonb_typeof(v_claims -> 'client_id') <> 'string' THEN
    RETURN v_error;
  END IF;
  v_cliente := v_claims ->> 'client_id';
  IF pg_catalog.btrim(v_cliente) = '' THEN
    RETURN v_error;
  END IF;

  BEGIN
    v_usuario := (event ->> 'user_id')::uuid;
    v_sub := (v_claims ->> 'sub')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN v_error;
  END;
  IF v_usuario IS NULL OR v_sub IS NULL OR v_usuario <> v_sub THEN
    RETURN v_error;
  END IF;

  SELECT c.audiencia_mcp INTO v_audiencia
  FROM private.configuracion_mcp AS c
  WHERE c.id = 1;
  IF v_audiencia IS NULL OR pg_catalog.btrim(v_audiencia) = '' THEN
    RETURN event;
  END IF;

  SELECT pg_catalog.count(*) INTO v_pares
  FROM private.conexiones_mcp AS con
  JOIN public.usuarios AS u
    ON u.id = con.usuario_id AND u.activo
  JOIN public.empresa_usuarios AS m
    ON m.empresa_id = con.empresa_id
   AND m.usuario_id = con.usuario_id
   AND m.activo
   AND m.estado = 'ACTIVA'
  JOIN public.perfiles AS p ON p.id = m.perfil_id AND p.activo
  JOIN public.empresas AS e
    ON e.id = con.empresa_id AND e.activa
  WHERE con.usuario_id = v_usuario
    AND con.tipo = 'OAUTH'
    AND con.estado = 'ACTIVA'
    AND con.puede_conectar
    AND con.client_id = v_cliente
    AND (con.expira_en IS NULL OR con.expira_en > pg_catalog.statement_timestamp());
  IF v_pares <> 1 THEN
    RETURN event;
  END IF;

  RETURN pg_catalog.jsonb_set(
    event, '{claims,aud}', pg_catalog.to_jsonb(v_audiencia));
END;
$$;

REVOKE ALL ON FUNCTION private.custom_access_token_hook(jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION private.custom_access_token_hook(jsonb)
  TO supabase_auth_admin;
