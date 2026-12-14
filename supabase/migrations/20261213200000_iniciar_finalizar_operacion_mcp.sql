-- TK-89: inicio y finalizacion atomicos de una operacion MCP sobre la
-- fundacion de conexiones (20261213120000), la evidencia de sesion web
-- (20261213130000), el limite/auditoria (20261213160000), la escritura
-- idempotente (20261213170000) y los helpers privados de las
-- escrituras acotadas (20261213180000): _validar_sello_escritura_mcp,
-- _reclamar_operacion_mcp y _completar_operacion_mcp se reutilizan sin
-- redefinirlos, porque rrhh_app no tiene EXECUTE sobre ellos y un
-- repositorio Drizzle no puede llamarlos directo. Solo SQL: sin
-- endpoint ni TS. Ninguna tabla nueva; las dos funciones publicadas
-- son SECURITY DEFINER con EXECUTE solo para rrhh_app.
--
-- Contrato de transaccion (lo cumple el llamador):
--   * Todo ocurre en UNA sola transaccion del llamador (en TS, la del
--     adaptador Drizzle): primero private.iniciar_operacion_mcp,
--     despues el negocio del repositorio (que puede usar
--     usuario_id/empresa_id devueltos por el inicio para acotar su
--     consulta a la empresa de la conexion) y por ultimo
--     private.finalizar_operacion_mcp. Como iniciar exige la puerta
--     de escritura, la fila de la conexion queda bloqueada FOR SHARE
--     hasta el fin de esa transaccion: revocar en concurrente espera.
--   * iniciar devuelve error NULL solo si la clave quedo reclamada en
--     private.conexion_mcp_operaciones (o ya estaba REPETIDA con
--     resultado, caso en el que no hay negocio que ejecutar). Ante
--     CUALQUIER error no nulo --y ante un false de finalizar-- el
--     llamador revierte la transaccion completa lanzando el codigo:
--     reclamacion, negocio y auditorias de ese intento desaparecen
--     juntos. Confirmar solo tras finalizar con true.
--
-- private.iniciar_operacion_mcp: valida el sello compartido, exige
-- private.exigir_escritura_conexion_mcp(p_conexion, p_permiso) con el
-- permiso exacto que pide el llamador (incluye empresa exacta del
-- actor, permite_escritura y evidencia de sesion web vigente con sus
-- anclas 2FA), valida el nombre de operacion con el mismo regex que
-- la tabla y que auditar_operacion_mcp
-- (^[a-z][a-z0-9_]{0,63}$; MCP-OPERACION-INVALIDA si no calza) y
-- reclama con _reclamar_operacion_mcp usando el usuario y la empresa
-- de la fila de la conexion. Si REPETIDA, audita REPETIDA en esta
-- transaccion (MCP-AUDITORIA-FALLIDA si no se puede registrar) y
-- devuelve el resultado guardado; si NUEVA, devuelve el id recien
-- reclamado sin resultado. Nunca toca el negocio. El registro de la
-- auditoria va NULL: una operacion generica no tiene categoria.
--
-- private.finalizar_operacion_mcp: lee la fila reclamada y completa
-- con _completar_operacion_mcp solo si calza todo: la correlacion de
-- finalizacion es exactamente la guardada al iniciar, la operacion
-- todavia no tiene resultado, resultado_id y resultado vienen ambos
-- no nulos (coherentes entre si) y la tupla
-- (conexion_id, usuario_id, empresa_id) de la fila sigue calzando con
-- la fila de la conexion. Recien ahi audita OK con esa correlacion.
-- No revalida la vigencia de la conexion (estado, vencimiento,
-- evidencia, permisos): el inicio ya sostuvo el FOR SHARE durante
-- toda la transaccion. Ante cualquier descalce devuelve false sin
-- completar (salvo una auditoria imposible tras completar, caso en
-- el que el false ordena igual revertir la transaccion).

CREATE OR REPLACE FUNCTION private.iniciar_operacion_mcp(
  p_conexion bigint,
  p_operacion text,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_permiso text
)
RETURNS TABLE (
  error text,
  operacion_id bigint,
  repetida boolean,
  resultado_id bigint,
  resultado jsonb,
  usuario_id uuid,
  empresa_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::jsonb, NULL::uuid, NULL::bigint;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, p_permiso);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::jsonb, NULL::uuid, NULL::bigint;
    RETURN;
  END IF;

  IF coalesce(p_operacion, '') !~ '^[a-z][a-z0-9_]{0,63}$' THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INVALIDA'::text, NULL::bigint, false,
      NULL::bigint, NULL::jsonb, NULL::uuid, NULL::bigint;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text, NULL::bigint, false,
      NULL::bigint, NULL::jsonb, NULL::uuid, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, p_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text, NULL::bigint, false,
      NULL::bigint, NULL::jsonb, NULL::uuid, NULL::bigint;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      p_operacion, 'REPETIDA', p_correlacion, NULL);
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text, NULL::bigint, false,
        NULL::bigint, NULL::jsonb, NULL::uuid, NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.operacion_id, true,
      v_reclamo.resultado_id, v_reclamo.resultado,
      v_conexion.usuario_id, v_conexion.empresa_id;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_reclamo.operacion_id, false,
    NULL::bigint, NULL::jsonb, v_conexion.usuario_id, v_conexion.empresa_id;
END;
$$;
REVOKE ALL ON FUNCTION private.iniciar_operacion_mcp(
    bigint, text, text, text, uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.iniciar_operacion_mcp(
    bigint, text, text, text, uuid, text)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.finalizar_operacion_mcp(
  p_operacion_id bigint,
  p_resultado_id bigint,
  p_resultado jsonb,
  p_correlacion uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_operacion record;
  v_auditado boolean;
BEGIN
  IF p_operacion_id IS NULL
     OR p_resultado_id IS NULL
     OR p_resultado IS NULL
     OR p_correlacion IS NULL
     OR p_correlacion = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RETURN false;
  END IF;

  SELECT o.* INTO v_operacion
  FROM private.conexion_mcp_operaciones AS o
  WHERE o.id = p_operacion_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF v_operacion.correlacion_id IS DISTINCT FROM p_correlacion THEN
    RETURN false;
  END IF;
  IF v_operacion.resultado_id IS NOT NULL OR v_operacion.resultado IS NOT NULL THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM private.conexiones_mcp AS con
    WHERE con.id = v_operacion.conexion_id
      AND con.usuario_id = v_operacion.usuario_id
      AND con.empresa_id = v_operacion.empresa_id
  ) THEN
    RETURN false;
  END IF;

  IF NOT private._completar_operacion_mcp(
       p_operacion_id, p_resultado_id, p_resultado) THEN
    RETURN false;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    v_operacion.conexion_id, v_operacion.usuario_id, v_operacion.empresa_id,
    v_operacion.operacion, 'OK', p_correlacion, NULL);
  IF NOT coalesce(v_auditado, false) THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION private.finalizar_operacion_mcp(
    bigint, bigint, jsonb, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.finalizar_operacion_mcp(
    bigint, bigint, jsonb, uuid)
  TO rrhh_app;

-- Lecturas mínimas para cerrar la transacción de vacaciones desde Drizzle:
-- rrhh_app no tiene SELECT directo sobre solicitudes_vacaciones.
CREATE OR REPLACE FUNCTION private.solicitud_vacaciones_por_clave_natural(
  p_empleado bigint, p_anio integer, p_desde date, p_hasta date
)
RETURNS TABLE (
  id bigint, empleado_id bigint, anio_periodo integer,
  desde date, hasta date, dias integer, estado text
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT v.id, v.empleado_id, v.anio_periodo::integer, v.fecha_desde, v.fecha_hasta,
    v.dias::integer, v.estado::text
  FROM public.solicitudes_vacaciones AS v
  JOIN public.empleados AS e ON e.id = v.empleado_id
  WHERE v.empleado_id = p_empleado
    AND v.anio_periodo = p_anio::smallint
    AND v.fecha_desde = p_desde
    AND v.fecha_hasta = p_hasta
    AND e.empresa_id = private.empresa_activa_id()
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS c
      WHERE c.usuario_activo AND c.perfil_activo
        AND ('vacaciones:solicitar' = ANY(c.permisos) OR 'vacaciones:aprobar' = ANY(c.permisos))
    )
  ORDER BY v.id DESC
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.solicitud_vacaciones_por_clave_natural(
    bigint, integer, date, date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.solicitud_vacaciones_por_clave_natural(
    bigint, integer, date, date)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.solicitud_vacaciones_resumen_mcp(p_solicitud bigint)
RETURNS TABLE (
  id bigint, empleado_id bigint, anio_periodo integer,
  desde date, hasta date, dias integer, estado text
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT v.id, v.empleado_id, v.anio_periodo::integer, v.fecha_desde, v.fecha_hasta,
    v.dias::integer, v.estado::text
  FROM public.solicitudes_vacaciones AS v
  JOIN public.empleados AS e ON e.id = v.empleado_id
  WHERE v.id = p_solicitud
    AND e.empresa_id = private.empresa_activa_id()
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS c
      WHERE c.usuario_activo AND c.perfil_activo
        AND ('vacaciones:solicitar' = ANY(c.permisos) OR 'vacaciones:aprobar' = ANY(c.permisos))
    )
$$;
REVOKE ALL ON FUNCTION private.solicitud_vacaciones_resumen_mcp(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.solicitud_vacaciones_resumen_mcp(bigint)
  TO rrhh_app;
