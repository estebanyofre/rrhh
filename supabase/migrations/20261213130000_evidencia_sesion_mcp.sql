-- TK-85: evidencia de origen en sesion web, por conexion MCP.
--
-- El token OAuth propio de una conexion MCP es AAL1 y vive en una sesion
-- distinta de la web: nunca prueba por si solo RN-AUT-22 ni se le inventa
-- un bypass. La prueba es esta evidencia, emitida una sola vez desde la
-- sesion web verificada del titular (verificada = RN-AUT-22 vigente en
-- ese momento) y revalidada en cada resolucion sin mirar esa sesion web.
--
-- Decision confirmada: cerrar la sesion web NO revoca el acceso MCP.
-- Por eso la resolucion (el hook y la futura resolucion de operaciones)
-- no depende de la existencia ni del refresh de auth.sessions tras el
-- logout: depende de la fila de evidencia y de anclas que sobreviven al
-- logout. La emision si es un acto en sesion viva: solo ahi se prueba la
-- pertenencia de la sesion web (usuario exacto) en auth.sessions, dentro
-- de la funcion SECURITY DEFINER de emision. rrhh_app no tiene SELECT
-- sobre auth.sessions ni sobre las tablas privadas de este modulo.
--
-- Anclas vigentes tras el logout:
--   * private.sesiones_2fa sobrevive al logout; el reset o la
--     inhabilitacion del doble factor la limpia (funciones existentes
--     de TK-56), y con ella caen las evidencias emitidas por esa via.
--   * El factor fotografiado al emitir (auth.mfa_factors) tambien
--     sobrevive al logout; resetearlo o desenrolarlo lo elimina, y
--     enrolar uno nuevo cambia su identidad. Ambas cosas dejan de
--     satisfacer la evidencia anterior: hay que re-autorizar.
--   * Si al emitir el titular NO tenia factor verificado, la evidencia
--     fotografia esa ausencia y solo sigue vigente mientras siga sin
--     factor. Enrolar despues la invalida aunque esa misma sesion web
--     luego se verifique (aal2 o registro): la autorizacion original
--     nunca paso por el segundo factor y debe emitirse de nuevo.
--   * Cuenta, perfil, membresia y empresa se revalidan siempre en la
--     resolucion (mismas condiciones que ya exigia el hook), asi que
--     inactivar cualquiera de ellos tambien suspende la prueba.
--
-- Contrato SQL para la etapa siguiente (creacion/resolucion en el
-- servidor; esta migracion no publica endpoint ni activa el hook):
--   * Emision: tras resolver la sesion web del titular como verificada
--     (RN-AUT-22) con su empresa exacta en contexto, llamar en el
--     servidor a
--       private.registrar_evidencia_sesion_web_mcp(conexion, sesion_web)
--     con el session_id de los claims firmados. Devuelve NULL si la
--     evidencia quedo registrada, o un codigo de error. La funcion
--     revalida en DB titular, empresa exacta, vigencia RRHH, sesion
--     viva y nivel RN-AUT-22: no se acepta ningun booleano del cliente.
--     Re-autorizar es volver a llamarla: reemplaza la foto anterior.
--   * Resolucion: exigir
--       private.evidencia_sesion_web_mcp_vigente(conexion_id)
--     en cada operacion MCP, ademas de la vigencia de sesion resuelta
--     por par (usuario, client_id) y la interseccion de permisos ya
--     definida. El hook de abajo ya lo exige para dar la audiencia
--     canonica; los tokens que no son de una conexion MCP elegible
--     quedan intactos, igual que antes.
--
-- Una sola evidencia vigente por conexion (PK conexion_id): la foto de
-- origen (sesion web, tenia factor, factor, vias aal2/registrada) se
-- reemplaza al re-autorizar; nunca conviven dos origenes para la misma
-- conexion.

CREATE TABLE private.evidencia_sesion_web_mcp (
  conexion_id bigint NOT NULL
    REFERENCES private.conexiones_mcp (id) ON DELETE CASCADE,
  empresa_id bigint NOT NULL,
  usuario_id uuid NOT NULL,
  sesion_origen_id uuid NOT NULL,
  tenia_doble_factor boolean NOT NULL,
  factor_id uuid,
  sesion_origen_aal2 boolean NOT NULL DEFAULT false,
  sesion_origen_registrada boolean NOT NULL DEFAULT false,
  emitido_en timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT evidencia_sesion_web_mcp_pk PRIMARY KEY (conexion_id),
  CONSTRAINT evidencia_sesion_web_mcp_membresia_fk
    FOREIGN KEY (empresa_id, usuario_id)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT evidencia_sesion_web_mcp_coherente CHECK (
    (NOT tenia_doble_factor
      AND factor_id IS NULL
      AND NOT sesion_origen_aal2
      AND NOT sesion_origen_registrada)
    OR
    (tenia_doble_factor
      AND factor_id IS NOT NULL
      AND (sesion_origen_aal2 OR sesion_origen_registrada))
  )
);
ALTER TABLE private.evidencia_sesion_web_mcp ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.evidencia_sesion_web_mcp
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Emision (solo en sesion viva): registra la evidencia de una conexion
-- exclusivamente desde la sesion web verificada de su titular, para la
-- empresa exacta de la conexion y con la vigencia RRHH vigente en ese
-- momento. Es la unica via que escribe la tabla.
CREATE OR REPLACE FUNCTION private.registrar_evidencia_sesion_web_mcp(
  conexion bigint,
  sesion_web uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dueno uuid := private.usuario_actual();
  v_conexion record;
  v_pedida text := pg_catalog.current_setting('app.empresa_id', true);
  v_factor uuid;
  v_tenia boolean;
  v_aal2 boolean := false;
  v_registrada boolean := false;
BEGIN
  IF v_dueno IS NULL THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF conexion IS NULL THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF sesion_web IS NULL THEN
    RETURN 'MCP-SESION-NO-VERIFICADA';
  END IF;

  SELECT c.* INTO v_conexion
  FROM private.conexiones_mcp AS c
  WHERE c.id = conexion;
  IF NOT FOUND OR v_conexion.usuario_id IS DISTINCT FROM v_dueno THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF v_pedida ~ '^[0-9]+$' AND v_pedida::bigint <> v_conexion.empresa_id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF v_conexion.empresa_id IS DISTINCT FROM private.empresa_activa_id() THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF v_conexion.estado <> 'ACTIVA'
     OR NOT v_conexion.puede_conectar
     OR (v_conexion.expira_en IS NOT NULL
         AND v_conexion.expira_en <= pg_catalog.statement_timestamp()) THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.usuarios AS u
    JOIN public.empresa_usuarios AS m
      ON m.empresa_id = v_conexion.empresa_id
     AND m.usuario_id = v_conexion.usuario_id
     AND m.activo
     AND m.estado = 'ACTIVA'
    JOIN public.perfiles AS p ON p.id = m.perfil_id AND p.activo
    JOIN public.empresas AS e
      ON e.id = v_conexion.empresa_id AND e.activa
    WHERE u.id = v_dueno AND u.activo
  ) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  -- Pertenencia y nivel de la sesion de origen, solo en este acto vivo.
  -- auth.sessions no se expone a rrhh_app: se lee solo aca adentro.
  SELECT s.aal::text = 'aal2' INTO v_aal2
  FROM auth.sessions AS s
  WHERE s.id = sesion_web AND s.user_id = v_dueno
    AND s.oauth_client_id IS NULL
    AND (s.not_after IS NULL OR s.not_after > pg_catalog.statement_timestamp());
  IF NOT FOUND THEN
    RETURN 'MCP-SESION-NO-VERIFICADA';
  END IF;

  SELECT f.id INTO v_factor
  FROM auth.mfa_factors AS f
  WHERE f.user_id = v_dueno
    AND f.factor_type = 'totp'
    AND f.status = 'verified'
  ORDER BY f.created_at NULLS LAST, f.id
  LIMIT 1;
  v_tenia := v_factor IS NOT NULL;
  v_registrada := EXISTS (
    SELECT 1 FROM private.sesiones_2fa AS s2
    WHERE s2.session_id = sesion_web AND s2.usuario_id = v_dueno
  );
  IF v_tenia AND NOT (coalesce(v_aal2, false) OR v_registrada) THEN
    RETURN 'MCP-SESION-NO-VERIFICADA';
  END IF;
  IF NOT v_tenia THEN
    v_aal2 := false;
    v_registrada := false;
  END IF;

  INSERT INTO private.evidencia_sesion_web_mcp (
    conexion_id, empresa_id, usuario_id, sesion_origen_id,
    tenia_doble_factor, factor_id, sesion_origen_aal2,
    sesion_origen_registrada, emitido_en
  ) VALUES (
    v_conexion.id, v_conexion.empresa_id, v_conexion.usuario_id, sesion_web,
    v_tenia, v_factor, coalesce(v_aal2, false), v_registrada,
    pg_catalog.statement_timestamp()
  )
  ON CONFLICT (conexion_id) DO UPDATE SET
    empresa_id = EXCLUDED.empresa_id,
    usuario_id = EXCLUDED.usuario_id,
    sesion_origen_id = EXCLUDED.sesion_origen_id,
    tenia_doble_factor = EXCLUDED.tenia_doble_factor,
    factor_id = EXCLUDED.factor_id,
    sesion_origen_aal2 = EXCLUDED.sesion_origen_aal2,
    sesion_origen_registrada = EXCLUDED.sesion_origen_registrada,
    emitido_en = EXCLUDED.emitido_en;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_evidencia_sesion_web_mcp(bigint, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_evidencia_sesion_web_mcp(bigint, uuid)
  TO rrhh_app;

-- Verificacion vigente (resolucion): la evidencia existe para esa
-- conexion exacta y sus anclas siguen siendo validas hoy. No lee
-- auth.sessions: ni la sesion web de origen ni la del token OAuth
-- necesitan seguir vivas para que la prueba siga vigente tras el
-- logout. Sigue fallando cerrada si la conexion vencio o se revoco, si
-- la cuenta/perfil/membresia/empresa dejaron de estar activos, si el
-- factor fotografiado ya no es el factor verificado actual, si la
-- sesion registrada de origen fue limpiada por un reset/inhabilitacion,
-- o si quien no tenia factor al emitir lo tiene ahora.
CREATE OR REPLACE FUNCTION private.evidencia_sesion_web_mcp_vigente(
  p_conexion bigint
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.conexiones_mcp AS con
    JOIN private.evidencia_sesion_web_mcp AS ev
      ON ev.conexion_id = con.id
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
    WHERE con.id = p_conexion
      AND con.estado = 'ACTIVA'
      AND con.puede_conectar
      AND (con.expira_en IS NULL
           OR con.expira_en > pg_catalog.statement_timestamp())
      AND ev.usuario_id = con.usuario_id
      AND ev.empresa_id = con.empresa_id
      AND (
        CASE
          WHEN NOT ev.tenia_doble_factor THEN NOT EXISTS (
            SELECT 1 FROM auth.mfa_factors AS f
            WHERE f.user_id = ev.usuario_id
              AND f.factor_type = 'totp'
              AND f.status = 'verified'
          )
          ELSE EXISTS (
            SELECT 1 FROM auth.mfa_factors AS f
            WHERE f.id = ev.factor_id
              AND f.user_id = ev.usuario_id
              AND f.factor_type = 'totp'
              AND f.status = 'verified'
          ) AND (
            NOT ev.sesion_origen_registrada OR EXISTS (
              SELECT 1 FROM private.sesiones_2fa AS s2
              WHERE s2.session_id = ev.sesion_origen_id
                AND s2.usuario_id = ev.usuario_id
            )
          )
        END
      )
  )
$$;
REVOKE ALL ON FUNCTION private.evidencia_sesion_web_mcp_vigente(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.evidencia_sesion_web_mcp_vigente(bigint)
  TO rrhh_app, supabase_auth_admin;

-- Hook de token: solo entrega la audiencia canonica a un par activo
-- (usuario, client_id) cuya evidencia de sesion web sigue vigente,
-- ademas de las condiciones de vigencia que ya exigia. No mira el aal
-- ni la sesion del propio token OAuth (aal1, sesion distinta), no
-- depende de auth.sessions tras el logout, y sigue sin tocar ningun
-- token que no sea de una conexion MCP elegible. Tampoco se activa
-- aca: sigue rigiendo el paso explicito de la migracion anterior.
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
    AND (con.expira_en IS NULL OR con.expira_en > pg_catalog.statement_timestamp())
    AND private.evidencia_sesion_web_mcp_vigente(con.id);
  IF v_pares <> 1 THEN
    RETURN event;
  END IF;

  RETURN pg_catalog.jsonb_set(
    event, '{claims,aud}', pg_catalog.to_jsonb(v_audiencia));
END;
$$;

REVOKE ALL ON FUNCTION private.custom_access_token_hook(jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.custom_access_token_hook(jsonb)
  TO supabase_auth_admin;
