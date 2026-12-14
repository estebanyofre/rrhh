-- TK-89: escrituras MCP idempotentes sobre la fundacion de
-- conexiones (20261213120000), la evidencia de sesion web
-- (20261213130000), el resolver (20261213140000), las operaciones
-- propias (20261213150000) y el limite/auditoria (20261213160000).
-- Solo SQL: sin endpoint ni TS. Ninguna tabla nueva queda accesible
-- en directo; rrhh_app solo ejecuta las dos funciones publicadas.
--
-- Contrato de transaccion (lo cumple el llamador):
--   * private.guardar_dia_calendario_mcp devuelve error NULL solo
--     cuando, en la MISMA transaccion, la clave quedo reclamada, el
--     negocio (private.guardar_calendario_empresa) cargo el dia, el
--     resultado minimal quedo guardado en la fila de la operacion y
--     la auditoria OK quedo registrada. Recien ahi el llamador
--     confirma y la escritura es visible fuera.
--   * Ante CUALQUIER error no nulo (sello invalido, puerta de
--     escritura, conflicto de idempotencia, codigo del negocio como
--     FER-CALENDARIO-DUPLICADO, u otro ante una auditoria que no se
--     pudo registrar) el llamador debe revertir la transaccion
--     completa: la reclamacion de la clave, el negocio y cualquier
--     auditoria de ese intento desaparecen con ella. Asi lo hace el
--     adaptador Drizzle lanzando el codigo dentro de su transaccion.
--     En particular, una fecha ya cargada con otra clave devuelve
--     FER-CALENDARIO-DUPLICADO y no deja operacion tras el rollback
--     (lo prueba la integracion, que confirma/revierte de verdad).
--
-- private.exigir_escritura_conexion_mcp(p_conexion, p_permiso):
--   Devuelve NULL si la escritura esta autorizada, o el codigo:
--   AUT-SIN-PERMISO (sin actor, sin permiso pedido, o el permiso no
--   esta en la conexion o en el actor actual),
--   AUT-FUERA-DE-ALCANCE (la empresa exacta del actor no es la de la
--   conexion; incluye contexto sin empresa exacta valida),
--   MCP-CONEXION-NO-AUTORIZADA (conexion inexistente o de otro
--   usuario, revocada, vencida, sin puede_conectar, o sin evidencia
--   de sesion web vigente: cuenta/perfil/membresia/empresa inactivos
--   o anclas de doble factor perdidas, ver 20261213130000),
--   MCP-ESCRITURA-NO-AUTORIZADA (la conexion no permite escritura).
--   La fila de la conexion se bloquea FOR SHARE hasta el fin de la
--   transaccion del llamador: serializa contra una revocacion
--   concurrente (que actualiza esa fila) sin bloquear a otros
--   lectores de la misma conexion.
--
-- private.guardar_dia_calendario_mcp(...): valida el sello antes que
-- nada (clave de idempotencia de 8 a 128 caracteres
-- [A-Za-z0-9][A-Za-z0-9._-]*, huella del payload hex64 en minusculas
-- y correlacion uuid real no nula ni de ceros; codigos
-- MCP-CLAVE-IDEMPOTENCIA-INVALIDA, MCP-HUELLA-INVALIDA y
-- MCP-CORRELACION-INVALIDA), exige la puerta de escritura para
-- feriados:administrar y recien entonces reclama la clave insertando
-- la fila de la operacion ANTES del negocio. Si la unicidad salta,
-- relee la fila existente: otra huella (o una fila sin resultado)
-- es MCP-IDEMPOTENCIA-CONFLICTO y el negocio no se ejecuta; la
-- misma huella devuelve el resultado guardado con repetida=true y
-- audita REPETIDA, tambien sin ejecutar el negocio. Si el negocio
-- devuelve un codigo, se devuelve tal cual. El resultado guardado
-- es minimal (id, fecha, nombre, tipo) y nunca se guarda el payload.

CREATE TABLE private.conexion_mcp_operaciones (
  id bigint GENERATED ALWAYS AS IDENTITY,
  conexion_id bigint NOT NULL
    REFERENCES private.conexiones_mcp (id) ON DELETE CASCADE,
  operacion text NOT NULL,
  clave_idempotencia text NOT NULL,
  usuario_id uuid NOT NULL,
  empresa_id bigint NOT NULL,
  huella_payload text NOT NULL,
  correlacion_id uuid NOT NULL,
  resultado_id bigint,
  resultado jsonb,
  creado_en timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  actualizado_en timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT conexion_mcp_operaciones_pk PRIMARY KEY (id),
  CONSTRAINT conexion_mcp_operaciones_clave_unica
    UNIQUE (conexion_id, operacion, clave_idempotencia),
  CONSTRAINT conexion_mcp_operaciones_membresia_fk
    FOREIGN KEY (empresa_id, usuario_id)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT conexion_mcp_operaciones_operacion_formato CHECK (
    operacion ~ '^[a-z][a-z0-9_]{0,63}$'
  ),
  CONSTRAINT conexion_mcp_operaciones_clave_formato CHECK (
    clave_idempotencia ~ '^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$'
  ),
  CONSTRAINT conexion_mcp_operaciones_huella_formato CHECK (
    huella_payload ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT conexion_mcp_operaciones_correlacion_no_cero CHECK (
    correlacion_id <> '00000000-0000-0000-0000-000000000000'::uuid
  ),
  CONSTRAINT conexion_mcp_operaciones_resultado_coherente CHECK (
    (resultado_id IS NULL) = (resultado IS NULL)
  )
);
ALTER TABLE private.conexion_mcp_operaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.conexion_mcp_operaciones
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE OR REPLACE FUNCTION private.exigir_escritura_conexion_mcp(
  p_conexion bigint,
  p_permiso text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_conexion record;
  v_empresa bigint;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF p_conexion IS NULL THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF pg_catalog.btrim(coalesce(p_permiso, '')) = '' THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT con.* INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion
  FOR SHARE;
  IF NOT FOUND THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF v_conexion.usuario_id IS DISTINCT FROM v_usuario THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;

  v_empresa := private._empresa_mcp_exacta();
  IF v_empresa IS DISTINCT FROM v_conexion.empresa_id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  IF v_conexion.estado <> 'ACTIVA'
     OR NOT v_conexion.puede_conectar
     OR (v_conexion.expira_en IS NOT NULL
         AND v_conexion.expira_en <= pg_catalog.statement_timestamp()) THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;
  IF NOT v_conexion.permite_escritura THEN
    RETURN 'MCP-ESCRITURA-NO-AUTORIZADA';
  END IF;
  IF NOT private.evidencia_sesion_web_mcp_vigente(p_conexion) THEN
    RETURN 'MCP-CONEXION-NO-AUTORIZADA';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM private.conexion_mcp_permisos AS cmp
    JOIN public.permisos AS p ON p.id = cmp.permiso_id
    WHERE cmp.conexion_id = p_conexion
      AND p.codigo = p_permiso
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM private.contexto_usuario() AS c
    WHERE c.id = v_usuario
      AND c.usuario_activo AND c.perfil_activo
      AND p_permiso = ANY(c.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.exigir_escritura_conexion_mcp(bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.exigir_escritura_conexion_mcp(bigint, text)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.guardar_dia_calendario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_fecha date,
  p_nombre text,
  p_tipo public.calendario_tipo
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  fecha date,
  nombre text,
  tipo text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'guardar_dia_calendario';
  v_error text;
  v_conexion record;
  v_operacion_id bigint;
  v_existente record;
  v_dia record;
  v_auditado boolean;
BEGIN
  IF coalesce(p_clave, '') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$' THEN
    RETURN QUERY SELECT 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;
  IF coalesce(p_huella, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN QUERY SELECT 'MCP-HUELLA-INVALIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;
  IF p_correlacion IS NULL
     OR p_correlacion = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RETURN QUERY SELECT 'MCP-CORRELACION-INVALIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO private.conexion_mcp_operaciones
      (conexion_id, operacion, clave_idempotencia, usuario_id, empresa_id,
       huella_payload, correlacion_id)
    VALUES
      (p_conexion, c_operacion, p_clave, v_conexion.usuario_id,
       v_conexion.empresa_id, p_huella, p_correlacion)
    RETURNING conexion_mcp_operaciones.id INTO v_operacion_id;
  EXCEPTION WHEN unique_violation THEN
    SELECT o.* INTO v_existente
    FROM private.conexion_mcp_operaciones AS o
    WHERE o.conexion_id = p_conexion
      AND o.operacion = c_operacion
      AND o.clave_idempotencia = p_clave;
    IF NOT FOUND
       OR v_existente.huella_payload IS DISTINCT FROM p_huella
       OR v_existente.usuario_id IS DISTINCT FROM v_conexion.usuario_id
       OR v_existente.empresa_id IS DISTINCT FROM v_conexion.empresa_id
       OR v_existente.resultado_id IS NULL
       OR v_existente.resultado IS NULL THEN
      RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text;
      RETURN;
    END IF;
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_existente.resultado_id, true,
      (v_existente.resultado->>'fecha')::date,
      v_existente.resultado->>'nombre',
      v_existente.resultado->>'tipo';
    RETURN;
  END;

  v_error := private.guardar_calendario_empresa(p_fecha, p_nombre, p_tipo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  SELECT c.id, c.fecha, c.nombre, c.tipo::text AS tipo_texto INTO v_dia
  FROM public.calendario_empresa AS c
  WHERE c.empresa_id = v_conexion.empresa_id
    AND c.fecha = p_fecha;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  UPDATE private.conexion_mcp_operaciones AS o
     SET resultado_id = v_dia.id,
         resultado = pg_catalog.jsonb_build_object(
           'id', v_dia.id, 'fecha', v_dia.fecha,
           'nombre', v_dia.nombre, 'tipo', v_dia.tipo_texto),
         actualizado_en = pg_catalog.statement_timestamp()
   WHERE o.id = v_operacion_id;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_dia.id, false,
    v_dia.fecha, v_dia.nombre, v_dia.tipo_texto;
END;
$$;
REVOKE ALL ON FUNCTION private.guardar_dia_calendario_mcp(
    bigint, text, text, uuid, date, text, public.calendario_tipo)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_dia_calendario_mcp(
    bigint, text, text, uuid, date, text, public.calendario_tipo)
  TO rrhh_app;
