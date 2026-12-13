-- TK-85: operaciones privadas de conexiones MCP sobre la fundacion de
-- 20261213120000, la evidencia de 20261213130000 y el resolver de
-- 20261213140000. Sin endpoint, sin CRUD publicado y sin tocar TS: el
-- rol de aplicacion solo ejecuta estas funciones (EXECUTE para rrhh_app)
-- y sigue sin acceso directo a las tablas privadas ni a auth.sessions.
--
-- Firmas operativas (todas SECURITY DEFINER, search_path=''):
--   * private.listar_conexiones_mcp_propias()
--       Devuelve las conexiones ACTIVAS del propio actor en la empresa
--       exacta pedida (app.usuario_id + app.empresa_id numerica igual a
--       private.empresa_activa_id(), con cuenta y perfil activos).
--       Nunca devuelve huella_clave ni client_id: la huella es la
--       credencial en forma de hash y el cliente no hace falta para
--       listar; tampoco devuelve secretos (SQL nunca los conoce).
--   * private.crear_conexion_mcp_clave_propia(
--       p_nombre text, p_integracion text, p_huella text,
--       p_permisos text[], p_permite_escritura boolean,
--       p_expira_en timestamptz, p_sesion_web uuid)
--       RETURNS TABLE (id bigint, error text)
--       Crea una CLAVE propia, ACTIVA y con puede_conectar, guardando
--       SOLO la huella SHA-256 recibida (64 hex minusculas; el secreto
--       en claro nunca llega a SQL ni se emite desde SQL). Exige sesión
--       web verificada del actor y registra la evidencia en la misma
--       transacción: si la evidencia falla, la fila creada se borra en
--       la misma transacción antes de devolver el código. Los permisos
--       concedidos deben ser subconjunto de los actuales del actor en
--       esa empresa (private.contexto_usuario()); con escritura la
--       expiración es obligatoria y futura. Sin duración máxima: no se
--       define ninguna (RN-MCP-03).
--   * private.crear_o_reautorizar_conexion_mcp_oauth_propia(
--       p_nombre text, p_integracion text, p_cliente text,
--       p_permisos text[], p_permite_escritura boolean,
--       p_expira_en timestamptz, p_sesion_web uuid)
--       RETURNS TABLE (id bigint, error text)
--       Para el consentimiento OAuth: debe llamarse ANTES del approve
--       de Supabase Auth y solo con el actor titular (el usuario sale
--       del contexto, nunca de un parámetro: esta SQL jamás consiente
--       en nombre de otro titular). Sin conexión activa para el par
--       exacto (actor, client_id) la crea con los permisos pedidos
--       (subconjunto actual del actor). Si ya existe en la empresa
--       exacta, la re-autoriza sin ampliar nada por mutación
--       implícita: permisos = intersección entre los ya concedidos y
--       los pedidos, escritura = ya concedida AND pedida, vencimiento
--       = el más próximo entre el vigente y el pedido (nunca se
--       extiende en silencio; solo un pedido futuro explícito revive
--       una conexión ya vencida). Ampliar permisos de una conexión
--       OAuth existente exige revocar y crear otra: es una decisión
--       de producto pendiente de confirmar, no se adivina acá.
--       Registrar la evidencia en esta llamada deja la conexión en
--       condiciones de que el approve posterior emita el token MCP.
--   * private.rotar_clave_conexion_mcp_propia(
--       p_conexion bigint, p_nueva_huella text, p_sesion_web uuid)
--       RETURNS TABLE (id bigint, error text)
--       Solo el titular, solo CLAVE activa y no vencida: reemplaza la
--       huella y re-registra la evidencia en la misma transacción; si
--       la evidencia falla, restaura la huella anterior. No cambia
--       permisos, escritura ni vencimiento (alcance reducido).
--   * private.revocar_conexion_mcp(p_conexion bigint) RETURNS text
--       NULL si revocó. Propia: el titular en su empresa exacta.
--       Ajena: solo un actor con perfil ADMIN activo en la empresa
--       exacta de la conexión (y app.empresa_id igual a esa empresa).
--       RRHH con usuarios:administrar no alcanza y el super admin sin
--       membresía ADMIN en esa empresa tampoco (RN-MCP-03). Revocar
--       no exige sesión web: es el cierre, no una emisión.
--
-- Códigos de error devueltos (text, NULL en éxito en las que mutan):
--   AUT-SIN-PERMISO, AUT-FUERA-DE-ALCANCE (mismos de la evidencia),
--   MCP-SESION-NO-VERIFICADA y MCP-CONEXION-NO-AUTORIZADA (existentes),
--   MCP-CONEXION-INVALIDA (nombre/integracion/cliente vacíos),
--   MCP-CLAVE-INVALIDA (huella fuera de formato o igual a la actual),
--   MCP-CLAVE-DUPLICADA (huella activa repetida),
--   MCP-CONEXION-DUPLICADA (par OAuth activo creado en otra empresa),
--   MCP-PERMISOS-INVALIDOS (pedidos fuera del subconjunto actual),
--   MCP-EXPIRACION-INVALIDA (escritura sin vencimiento o vencida),
--   MCP-CONEXION-YA-REVOCADA.
--
-- Pendientes de producto (no se inventan acá):
--   * Si un ADMIN debe poder LISTAR conexiones ajenas de su empresa o
--     el listado queda solo propio (esta migración: solo propio).
--   * Si OAUTH con escritura también obliga expiración al crear: el
--     CHECK vigente solo lo exige a CLAVE y acá se conserva eso.
--   * Si re-autorizar OAUTH puede ampliar permisos con consentimiento
--     explícito nuevo o exige revocar y recrear (esta migración: no
--     amplía; ver arriba).

-- Empresa exacta validada del actor, o NULL si falta el contexto
-- app.usuario_id/app.empresa_id, si la pedida no es la activa, o si la
-- cuenta o el perfil no están activos. Sin EXECUTE para rrhh_app: solo
-- la ejecutan las funciones operativas (SECURITY DEFINER del dueño).
CREATE OR REPLACE FUNCTION private._empresa_mcp_exacta()
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH pedida AS (
    SELECT pg_catalog.current_setting('app.empresa_id', true) AS valor
  ), activa AS (
    SELECT private.empresa_activa_id() AS empresa_id
  )
  SELECT a.empresa_id
  FROM pedida AS p
  JOIN activa AS a
    ON (CASE WHEN p.valor ~ '^[0-9]+$'
             THEN a.empresa_id = p.valor::bigint ELSE false END)
  WHERE private.usuario_actual() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS c
      WHERE c.id = private.usuario_actual()
        AND c.usuario_activo AND c.perfil_activo
    )
$$;
REVOKE ALL ON FUNCTION private._empresa_mcp_exacta()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Permisos pedidos ya limpios (distintos, ordenados) solo si son
-- subconjunto de los actuales del actor; NULL en cualquier otro caso.
-- NULL de entrada vale como arreglo vacío explícito.
CREATE OR REPLACE FUNCTION private._permisos_mcp_validos(p_permisos text[])
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH actor AS (
    SELECT c.permisos
    FROM private.contexto_usuario() AS c
    WHERE c.id = private.usuario_actual()
      AND c.usuario_activo AND c.perfil_activo
  ), solicitados AS (
    SELECT DISTINCT s.codigo
    FROM pg_catalog.unnest(coalesce(p_permisos, '{}'::text[])) AS s(codigo)
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM actor) THEN NULL
    WHEN EXISTS (
      SELECT 1 FROM solicitados AS s
      WHERE s.codigo IS NULL
         OR NOT EXISTS (
           SELECT 1 FROM actor AS a
           WHERE s.codigo = ANY(a.permisos)
         )
    ) THEN NULL
    ELSE coalesce(
      (SELECT pg_catalog.array_agg(s.codigo ORDER BY s.codigo)
       FROM solicitados AS s), '{}'::text[])
  END
$$;
REVOKE ALL ON FUNCTION private._permisos_mcp_validos(text[])
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Prechequeo de la sesión web del actor con el mismo criterio RN-AUT-22
-- que revalida private.registrar_evidencia_sesion_web_mcp al emitir:
-- sesión viva, oauth_client_id nulo, del usuario exacto, y verificada
-- (sin factor alcanza la sesión viva; con factor, aal2 o registrada en
-- private.sesiones_2fa). Sirve para rechazar antes de escribir; la
-- emisión sigue siendo la autoridad dentro de la misma transacción.
CREATE OR REPLACE FUNCTION private._sesion_web_mcp_verificada(
  p_usuario uuid,
  p_sesion uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.sessions AS s
    WHERE s.id = p_sesion
      AND s.user_id = p_usuario
      AND s.oauth_client_id IS NULL
      AND (s.not_after IS NULL OR s.not_after > pg_catalog.statement_timestamp())
      AND (
        NOT EXISTS (
          SELECT 1 FROM auth.mfa_factors AS f
          WHERE f.user_id = p_usuario
            AND f.factor_type = 'totp' AND f.status = 'verified'
        )
        OR s.aal::text = 'aal2'
        OR EXISTS (
          SELECT 1 FROM private.sesiones_2fa AS s2
          WHERE s2.session_id = p_sesion AND s2.usuario_id = p_usuario
        )
      )
  )
$$;
REVOKE ALL ON FUNCTION private._sesion_web_mcp_verificada(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Listado propio: solo conexiones ACTIVAS del actor en la empresa
-- exacta del contexto. Sin huella ni client_id en la salida.
CREATE OR REPLACE FUNCTION private.listar_conexiones_mcp_propias()
RETURNS TABLE (
  id bigint,
  empresa_id bigint,
  usuario_id uuid,
  integracion text,
  nombre text,
  tipo text,
  estado text,
  puede_conectar boolean,
  permite_escritura boolean,
  permisos text[],
  expira_en timestamptz,
  ultimo_uso_en timestamptz,
  creado_en timestamptz,
  actualizado_en timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    con.id,
    con.empresa_id,
    con.usuario_id,
    con.integracion,
    con.nombre,
    con.tipo::text,
    con.estado::text,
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
    con.creado_en,
    con.actualizado_en
  FROM private.conexiones_mcp AS con
  WHERE con.usuario_id = private.usuario_actual()
    AND con.empresa_id = private._empresa_mcp_exacta()
    AND con.estado = 'ACTIVA'
  ORDER BY con.creado_en DESC, con.id DESC
$$;
REVOKE ALL ON FUNCTION private.listar_conexiones_mcp_propias()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_conexiones_mcp_propias()
  TO rrhh_app;

-- Creación propia de una conexión CLAVE (ver firma y contrato arriba).
CREATE OR REPLACE FUNCTION private.crear_conexion_mcp_clave_propia(
  p_nombre text,
  p_integracion text,
  p_huella text,
  p_permisos text[],
  p_permite_escritura boolean,
  p_expira_en timestamptz,
  p_sesion_web uuid
)
RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_empresa bigint := private._empresa_mcp_exacta();
  v_permisos text[];
  v_escritura boolean := coalesce(p_permite_escritura, false);
  v_nuevo bigint;
  v_err text;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF v_empresa IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;
  IF pg_catalog.btrim(coalesce(p_nombre, '')) = ''
     OR pg_catalog.btrim(coalesce(p_integracion, '')) = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-CONEXION-INVALIDA'::text;
    RETURN;
  END IF;
  IF coalesce(p_huella, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-CLAVE-INVALIDA'::text;
    RETURN;
  END IF;
  IF p_expira_en IS NOT NULL
     AND p_expira_en <= pg_catalog.statement_timestamp() THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-EXPIRACION-INVALIDA'::text;
    RETURN;
  END IF;
  IF v_escritura AND p_expira_en IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-EXPIRACION-INVALIDA'::text;
    RETURN;
  END IF;
  v_permisos := private._permisos_mcp_validos(p_permisos);
  IF v_permisos IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-PERMISOS-INVALIDOS'::text;
    RETURN;
  END IF;
  IF NOT private._sesion_web_mcp_verificada(v_usuario, p_sesion_web) THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-SESION-NO-VERIFICADA'::text;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO private.conexiones_mcp (
      empresa_id, usuario_id, integracion, nombre, tipo,
      puede_conectar, permite_escritura, huella_clave, expira_en
    ) VALUES (
      v_empresa, v_usuario,
      pg_catalog.btrim(p_integracion), pg_catalog.btrim(p_nombre), 'CLAVE',
      true, v_escritura, p_huella, p_expira_en
    )
    RETURNING conexiones_mcp.id INTO v_nuevo;
    INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
    SELECT v_nuevo, p.id
    FROM public.permisos AS p
    WHERE p.codigo = ANY(v_permisos);
  EXCEPTION
    WHEN unique_violation THEN
      RETURN QUERY SELECT NULL::bigint, 'MCP-CLAVE-DUPLICADA'::text;
      RETURN;
    WHEN foreign_key_violation THEN
      RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
      RETURN;
    WHEN check_violation THEN
      RETURN QUERY SELECT NULL::bigint, 'MCP-CONEXION-INVALIDA'::text;
      RETURN;
  END;

  v_err := private.registrar_evidencia_sesion_web_mcp(v_nuevo, p_sesion_web);
  IF v_err IS NOT NULL THEN
    DELETE FROM private.conexiones_mcp WHERE id = v_nuevo;
    RETURN QUERY SELECT NULL::bigint, v_err;
    RETURN;
  END IF;
  RETURN QUERY SELECT v_nuevo, NULL::text;
END;
$$;
REVOKE ALL ON FUNCTION private.crear_conexion_mcp_clave_propia(
    text, text, text, text[], boolean, timestamptz, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.crear_conexion_mcp_clave_propia(
    text, text, text, text[], boolean, timestamptz, uuid)
  TO rrhh_app;

-- Creación/re-autorización propia de una conexión OAUTH para el
-- consentimiento, antes del approve (ver contrato arriba).
CREATE OR REPLACE FUNCTION private.crear_o_reautorizar_conexion_mcp_oauth_propia(
  p_nombre text,
  p_integracion text,
  p_cliente text,
  p_permisos text[],
  p_permite_escritura boolean,
  p_expira_en timestamptz,
  p_sesion_web uuid
)
RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_empresa bigint := private._empresa_mcp_exacta();
  v_permisos text[];
  v_escritura boolean := coalesce(p_permite_escritura, false);
  v_actual record;
  v_nuevo bigint;
  v_err text;
  v_permisos_antes text[] := '{}'::text[];
  v_permisos_efectivos text[];
  v_escritura_efectiva boolean;
  v_expira_efectiva timestamptz;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF v_empresa IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;
  IF pg_catalog.btrim(coalesce(p_nombre, '')) = ''
     OR pg_catalog.btrim(coalesce(p_integracion, '')) = ''
     OR pg_catalog.btrim(coalesce(p_cliente, '')) = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-CONEXION-INVALIDA'::text;
    RETURN;
  END IF;
  IF p_expira_en IS NOT NULL
     AND p_expira_en <= pg_catalog.statement_timestamp() THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-EXPIRACION-INVALIDA'::text;
    RETURN;
  END IF;
  v_permisos := private._permisos_mcp_validos(p_permisos);
  IF v_permisos IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-PERMISOS-INVALIDOS'::text;
    RETURN;
  END IF;
  IF NOT private._sesion_web_mcp_verificada(v_usuario, p_sesion_web) THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-SESION-NO-VERIFICADA'::text;
    RETURN;
  END IF;

  SELECT con.* INTO v_actual
  FROM private.conexiones_mcp AS con
  WHERE con.usuario_id = v_usuario
    AND con.tipo = 'OAUTH'
    AND con.estado = 'ACTIVA'
    AND con.client_id = p_cliente
  FOR UPDATE;
  IF FOUND AND v_actual.empresa_id IS DISTINCT FROM v_empresa THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;

  IF NOT FOUND THEN
    BEGIN
      INSERT INTO private.conexiones_mcp (
        empresa_id, usuario_id, integracion, nombre, tipo,
        puede_conectar, permite_escritura, client_id, expira_en
      ) VALUES (
        v_empresa, v_usuario,
        pg_catalog.btrim(p_integracion), pg_catalog.btrim(p_nombre), 'OAUTH',
        true, v_escritura, p_cliente, p_expira_en
      )
      RETURNING conexiones_mcp.id INTO v_nuevo;
      INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
      SELECT v_nuevo, p.id
      FROM public.permisos AS p
      WHERE p.codigo = ANY(v_permisos);
    EXCEPTION
      WHEN unique_violation THEN
        RETURN QUERY SELECT NULL::bigint, 'MCP-CONEXION-DUPLICADA'::text;
        RETURN;
      WHEN foreign_key_violation THEN
        RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
        RETURN;
      WHEN check_violation THEN
        RETURN QUERY SELECT NULL::bigint, 'MCP-CONEXION-INVALIDA'::text;
        RETURN;
    END;
    v_err := private.registrar_evidencia_sesion_web_mcp(v_nuevo, p_sesion_web);
    IF v_err IS NOT NULL THEN
      DELETE FROM private.conexiones_mcp WHERE id = v_nuevo;
      RETURN QUERY SELECT NULL::bigint, v_err;
      RETURN;
    END IF;
    RETURN QUERY SELECT v_nuevo, NULL::text;
    RETURN;
  END IF;

  -- Re-autorización sin amplificar: intersección de permisos,
  -- escritura AND y el vencimiento que llegue primero.
  SELECT coalesce(
           (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
            FROM private.conexion_mcp_permisos AS cmp
            JOIN public.permisos AS p ON p.id = cmp.permiso_id
            WHERE cmp.conexion_id = v_actual.id),
           '{}'::text[])
    INTO v_permisos_antes;
  SELECT coalesce(
           (SELECT pg_catalog.array_agg(s.codigo ORDER BY s.codigo)
            FROM pg_catalog.unnest(v_permisos_antes) AS s(codigo)
            WHERE s.codigo = ANY(v_permisos)),
           '{}'::text[])
    INTO v_permisos_efectivos;
  v_escritura_efectiva := v_actual.permite_escritura AND v_escritura;
  IF v_actual.expira_en IS NULL THEN
    v_expira_efectiva := p_expira_en;
  ELSIF p_expira_en IS NULL THEN
    v_expira_efectiva := v_actual.expira_en;
  ELSE
    v_expira_efectiva := pg_catalog.least(v_actual.expira_en, p_expira_en);
  END IF;
  -- Solo un pedido explícito futuro revive una conexión vencida; si
  -- ni así hay futuro, no se toca nada.
  IF v_expira_efectiva IS NOT NULL
     AND v_expira_efectiva <= pg_catalog.statement_timestamp()
     AND p_expira_en IS NOT NULL
     AND p_expira_en > pg_catalog.statement_timestamp() THEN
    v_expira_efectiva := p_expira_en;
  END IF;
  IF v_expira_efectiva IS NOT NULL
     AND v_expira_efectiva <= pg_catalog.statement_timestamp() THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-EXPIRACION-INVALIDA'::text;
    RETURN;
  END IF;
  UPDATE private.conexiones_mcp AS con
     SET nombre = pg_catalog.btrim(p_nombre),
         integracion = pg_catalog.btrim(p_integracion),
         puede_conectar = true,
         permite_escritura = v_escritura_efectiva,
         expira_en = v_expira_efectiva,
         actualizado_en = pg_catalog.statement_timestamp()
   WHERE con.id = v_actual.id;
  DELETE FROM private.conexion_mcp_permisos AS cmp
   WHERE cmp.conexion_id = v_actual.id;
  INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
  SELECT v_actual.id, p.id
  FROM public.permisos AS p
  WHERE p.codigo = ANY(v_permisos_efectivos);

  v_err := private.registrar_evidencia_sesion_web_mcp(v_actual.id, p_sesion_web);
  IF v_err IS NOT NULL THEN
    UPDATE private.conexiones_mcp AS con
       SET nombre = v_actual.nombre,
           integracion = v_actual.integracion,
           puede_conectar = v_actual.puede_conectar,
           permite_escritura = v_actual.permite_escritura,
           expira_en = v_actual.expira_en,
           actualizado_en = v_actual.actualizado_en
     WHERE con.id = v_actual.id;
    DELETE FROM private.conexion_mcp_permisos AS cmp
     WHERE cmp.conexion_id = v_actual.id;
    INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
    SELECT v_actual.id, p.id
    FROM public.permisos AS p
    WHERE p.codigo = ANY(v_permisos_antes);
    RETURN QUERY SELECT NULL::bigint, v_err;
    RETURN;
  END IF;
  RETURN QUERY SELECT v_actual.id, NULL::text;
END;
$$;
REVOKE ALL ON FUNCTION private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    text, text, text, text[], boolean, timestamptz, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    text, text, text, text[], boolean, timestamptz, uuid)
  TO rrhh_app;

-- Rotación propia de la huella de una CLAVE (ver contrato arriba).
CREATE OR REPLACE FUNCTION private.rotar_clave_conexion_mcp_propia(
  p_conexion bigint,
  p_nueva_huella text,
  p_sesion_web uuid
)
RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_empresa bigint := private._empresa_mcp_exacta();
  v_conexion record;
  v_err text;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF v_empresa IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;
  IF coalesce(p_nueva_huella, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-CLAVE-INVALIDA'::text;
    RETURN;
  END IF;
  IF NOT private._sesion_web_mcp_verificada(v_usuario, p_sesion_web) THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-SESION-NO-VERIFICADA'::text;
    RETURN;
  END IF;

  SELECT con.* INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion
  FOR UPDATE;
  IF NOT FOUND
     OR v_conexion.usuario_id IS DISTINCT FROM v_usuario
     OR v_conexion.empresa_id IS DISTINCT FROM v_empresa
     OR v_conexion.tipo <> 'CLAVE'
     OR v_conexion.estado <> 'ACTIVA'
     OR (v_conexion.expira_en IS NOT NULL
         AND v_conexion.expira_en <= pg_catalog.statement_timestamp()) THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-CONEXION-NO-AUTORIZADA'::text;
    RETURN;
  END IF;
  IF p_nueva_huella = v_conexion.huella_clave THEN
    RETURN QUERY SELECT NULL::bigint, 'MCP-CLAVE-INVALIDA'::text;
    RETURN;
  END IF;

  BEGIN
    UPDATE private.conexiones_mcp AS con
       SET huella_clave = p_nueva_huella,
           actualizado_en = pg_catalog.statement_timestamp()
     WHERE con.id = v_conexion.id;
  EXCEPTION
    WHEN unique_violation THEN
      RETURN QUERY SELECT NULL::bigint, 'MCP-CLAVE-DUPLICADA'::text;
      RETURN;
  END;

  v_err := private.registrar_evidencia_sesion_web_mcp(
    v_conexion.id, p_sesion_web);
  IF v_err IS NOT NULL THEN
    UPDATE private.conexiones_mcp AS con
       SET huella_clave = v_conexion.huella_clave,
           actualizado_en = v_conexion.actualizado_en
     WHERE con.id = v_conexion.id;
    RETURN QUERY SELECT NULL::bigint, v_err;
    RETURN;
  END IF;
  RETURN QUERY SELECT v_conexion.id, NULL::text;
END;
$$;
REVOKE ALL ON FUNCTION private.rotar_clave_conexion_mcp_propia(bigint, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.rotar_clave_conexion_mcp_propia(bigint, text, uuid)
  TO rrhh_app;

-- Revocación propia o ajena por ADMIN de la empresa exacta (sin
-- sesión web: revocar no emite nada).
CREATE OR REPLACE FUNCTION private.revocar_conexion_mcp(p_conexion bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_conexion record;
  v_tocado int;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF p_conexion IS NULL THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  SELECT con.* INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF private._empresa_mcp_exacta() IS DISTINCT FROM v_conexion.empresa_id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF v_conexion.usuario_id IS DISTINCT FROM v_usuario
     AND NOT EXISTS (
       SELECT 1 FROM private.contexto_usuario() AS c
       WHERE c.id = v_usuario
         AND c.perfil = 'ADMIN'
         AND c.usuario_activo AND c.perfil_activo
     ) THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF v_conexion.estado = 'REVOCADA' THEN
    RETURN 'MCP-CONEXION-YA-REVOCADA';
  END IF;

  UPDATE private.conexiones_mcp AS con
     SET estado = 'REVOCADA',
         revocado_en = pg_catalog.statement_timestamp(),
         actualizado_en = pg_catalog.statement_timestamp()
   WHERE con.id = v_conexion.id
     AND con.estado = 'ACTIVA';
  GET DIAGNOSTICS v_tocado = ROW_COUNT;
  IF v_tocado = 0 THEN
    RETURN 'MCP-CONEXION-YA-REVOCADA';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.revocar_conexion_mcp(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.revocar_conexion_mcp(bigint)
  TO rrhh_app;
