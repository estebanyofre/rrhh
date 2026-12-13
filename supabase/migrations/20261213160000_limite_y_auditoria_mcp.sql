-- TK-85: limite fijo por ventana de 60 segundos por conexion MCP y
-- auditoria privada por operacion. Solo SQL: sin endpoint ni TS. El
-- backend resuelve y autentica la conexion como hasta ahora y, por
-- cada peticion autenticada, llama a estas dos funciones (EXECUTE
-- solo para rrhh_app; ninguna tabla queda accesible en directo).
--
-- Limite (private.admitir_peticion_mcp):
--   * Ventana fija de 60 segundos por conexion, anclada en la primera
--     peticion admitida de la ventana (ventana_inicio). El estado es
--     UNA sola fila por conexion en private.conexion_mcp_limite: al
--     vencer la ventana esa misma fila se reinicia a 1, nunca una
--     fila por ventana, asi que esta tabla no crece con el tiempo.
--   * p_limite es el tope tecnico por ventana que pasa el backend
--     desde su configuracion; la SQL lo valida (1..10000, no nulo)
--     antes de contar nada.
--   * Exige la tupla exacta (conexion, usuario, empresa) de la fila
--     de la conexion y private.evidencia_sesion_web_mcp_vigente de
--     esa misma conexion (activa, no vencida ni revocada, cuenta /
--     membresia / perfil / empresa activos y anclas de doble factor).
--     La fila de la conexion se bloquea FOR UPDATE, asi que la
--     admision se serializa por conexion contra si misma y contra
--     la revocacion (que tambien bloquea la fila).
--   * Solo cuando admite consume cuota (incrementa peticiones o
--     reinicia la ventana vencida) y fija ultimo_uso_en. Todo
--     rechazo (limite invalido, IDs cruzados, sin evidencia,
--     revocada o sobre el tope) devuelve false sin contar, sin
--     crear estado y sin tocar ultimo_uso_en.
--
-- Auditoria (private.auditar_operacion_mcp):
--   * Reutiliza public.auditoria_eventos porque calza sin forzar:
--     ya es el rastro append-only del sistema, con RLS activa, sin
--     privilegios directos para rrhh_app/anon/authenticated/
--     service_role y sin ninguna FK, asi que revocar o borrar una
--     conexion no borra su rastro. entidad_id guarda la conexion,
--     usuario_id el titular, accion es OPERACION_MCP, entidad es
--     conexiones_mcp, y el resto va validado en datos_nuevos
--     (empresa_id, operacion, resultado, correlacion, registro).
--     Los indices existentes (entidad, entidad_id) y (usuario_id,
--     creado_en) cubren la consulta por conexion y por usuario.
--   * Formas admitidas (sin datos sensibles ni texto libre):
--     p_operacion nombre simple en minusculas de hasta 64 caracteres
--     (^[a-z][a-z0-9_]{0,63}$; p. ej. consultar_calendario_feriados);
--     p_resultado codigo en mayusculas de hasta 64 (^[A-Z]
--     [A-Z0-9_-]{0,63}$; p. ej. OK o MCP-CONEXION-NO-AUTORIZADA);
--     p_correlacion uuid real, no nulo ni todo ceros; p_registro
--     NULL o codigo/nombre simple de hasta 64 sin espacios
--     (^[A-Za-z][A-Za-z0-9_:-]{0,63}$; p. ej. calendario). El backend
--     solo pasa codigos categoricos: nunca nombres, documentos,
--     credenciales ni parametros de la operacion.
--   * Exige la relacion exacta (la conexion indicada pertenece a
--     ese usuario y esa empresa), pero NO la vigencia: si la
--     conexion fue revocada concurrentemente despues de una
--     operacion ya autorizada, la evidencia igual se guarda. Sin
--     fila de conexion ya no hay relacion que contrastar y devuelve
--     false. Devuelve false sin escribir ante cualquier entrada
--     invalida o cruzada; true solo si la fila quedo registrada.
--
-- Contrato para el adaptador:
--   admitir ANTES de ejecutar la peticion autenticada; false es
--   rechazo cerrado (no ejecutar). auditar DESPUES de la operacion,
--   con resultado OK o el codigo estable del error de dominio, la
--   correlacion de la peticion y el registro simple o NULL.

CREATE TABLE private.conexion_mcp_limite (
  conexion_id bigint NOT NULL
    REFERENCES private.conexiones_mcp (id) ON DELETE CASCADE,
  ventana_inicio timestamptz NOT NULL,
  peticiones integer NOT NULL DEFAULT 0,
  CONSTRAINT conexion_mcp_limite_pk PRIMARY KEY (conexion_id),
  CONSTRAINT conexion_mcp_limite_peticiones_rango CHECK (
    peticiones >= 0 AND peticiones <= 10000
  )
);
ALTER TABLE private.conexion_mcp_limite ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.conexion_mcp_limite
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE OR REPLACE FUNCTION private.admitir_peticion_mcp(
  p_conexion bigint,
  p_usuario uuid,
  p_empresa bigint,
  p_limite integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ahora timestamptz := pg_catalog.statement_timestamp();
  v_ventana timestamptz;
  v_peticiones integer;
BEGIN
  IF p_conexion IS NULL
     OR p_usuario IS NULL
     OR p_empresa IS NULL
     OR p_limite IS NULL
     OR p_limite < 1
     OR p_limite > 10000 THEN
    RETURN false;
  END IF;

  PERFORM con.id
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion
    AND con.usuario_id = p_usuario
    AND con.empresa_id = p_empresa
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF NOT private.evidencia_sesion_web_mcp_vigente(p_conexion) THEN
    RETURN false;
  END IF;

  SELECT e.ventana_inicio, e.peticiones INTO v_ventana, v_peticiones
  FROM private.conexion_mcp_limite AS e
  WHERE e.conexion_id = p_conexion
  FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO private.conexion_mcp_limite
      (conexion_id, ventana_inicio, peticiones)
    VALUES (p_conexion, v_ahora, 1);
  ELSIF v_ventana + pg_catalog.make_interval(secs => 60) <= v_ahora THEN
    UPDATE private.conexion_mcp_limite AS e
       SET ventana_inicio = v_ahora, peticiones = 1
     WHERE e.conexion_id = p_conexion;
  ELSIF v_peticiones < p_limite THEN
    UPDATE private.conexion_mcp_limite AS e
       SET peticiones = v_peticiones + 1
     WHERE e.conexion_id = p_conexion;
  ELSE
    RETURN false;
  END IF;

  UPDATE private.conexiones_mcp AS con
     SET ultimo_uso_en = v_ahora
   WHERE con.id = p_conexion
     AND con.usuario_id = p_usuario
     AND con.empresa_id = p_empresa;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION private.admitir_peticion_mcp(bigint, uuid, bigint, integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.admitir_peticion_mcp(bigint, uuid, bigint, integer)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.auditar_operacion_mcp(
  p_conexion bigint,
  p_usuario uuid,
  p_empresa bigint,
  p_operacion text,
  p_resultado text,
  p_correlacion uuid,
  p_registro text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_conexion IS NULL
     OR p_usuario IS NULL
     OR p_empresa IS NULL
     OR p_correlacion IS NULL
     OR p_correlacion = '00000000-0000-0000-0000-000000000000'::uuid
     OR coalesce(p_operacion, '') !~ '^[a-z][a-z0-9_]{0,63}$'
     OR coalesce(p_resultado, '') !~ '^[A-Z][A-Z0-9_-]{0,63}$'
     OR (p_registro IS NOT NULL
         AND p_registro !~ '^[A-Za-z][A-Za-z0-9_:-]{0,63}$') THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM private.conexiones_mcp AS con
    WHERE con.id = p_conexion
      AND con.usuario_id = p_usuario
      AND con.empresa_id = p_empresa
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.auditoria_eventos
    (usuario_id, accion, entidad, entidad_id, datos_nuevos, creado_en)
  VALUES (
    p_usuario, 'OPERACION_MCP', 'conexiones_mcp', p_conexion,
    pg_catalog.jsonb_build_object(
      'empresa_id', p_empresa,
      'operacion', p_operacion,
      'resultado', p_resultado,
      'correlacion', p_correlacion,
      'registro', p_registro
    ),
    pg_catalog.statement_timestamp()
  );
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION private.auditar_operacion_mcp(bigint, uuid, bigint, text, text, uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.auditar_operacion_mcp(bigint, uuid, bigint, text, text, uuid, text)
  TO rrhh_app;
