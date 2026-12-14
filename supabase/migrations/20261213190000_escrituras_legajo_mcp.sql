-- TK-89: escrituras MCP de legajo sobre la fundacion de conexiones
-- (20261213120000), la evidencia de sesion web (20261213130000), el
-- resolver (20261213140000), las operaciones propias
-- (20261213150000), el limite/auditoria (20261213160000), la primera
-- escritura idempotente (20261213170000) y las escrituras acotadas
-- (20261213180000), de la que se reutilizan los helpers privados
-- _validar_sello_escritura_mcp, _reclamar_operacion_mcp y
-- _completar_operacion_mcp sin redefinirlos. Solo SQL: sin endpoint
-- ni TS. Solo rrhh_app ejecuta los wrappers publicados; los helpers
-- privados no tienen EXECUTE para ningun rol de la API (solo los
-- corren los wrappers SECURITY DEFINER).
--
-- Contrato de transaccion (lo cumple el llamador, igual que en
-- 20261213170000 y 20261213180000): cada wrapper devuelve error NULL
-- solo cuando, en la MISMA transaccion, la clave quedo reclamada en
-- private.conexion_mcp_operaciones, el negocio privado se ejecuto, el
-- resultado minimal quedo guardado en la fila de la operacion y la
-- auditoria OK quedo registrada. Ante CUALQUIER error no nulo el
-- llamador revierte la transaccion completa (en TS, el adaptador
-- Drizzle lanza el codigo dentro de su transaccion): la reclamacion,
-- el negocio y cualquier auditoria de ese intento desaparecen.
--
-- Wrappers (todos validan el sello, exigen
-- private.exigir_escritura_conexion_mcp con su permiso exacto --que a
-- su vez exige la empresa exacta del actor igual a la de la conexion
-- y la evidencia de sesion web vigente, incluido el ancla 2FA--,
-- reclaman antes del negocio y nunca guardan payload ni resultado
-- sensible: ni DNI, ni cuit/cbu, ni contacto, ni motivo, ni
-- observaciones; el resultado guardado solo lleva ids, fechas y, en
-- su caso, el ciclo o el flag de eliminacion):
--   1. crear_empleado_mcp: personal:escribir; negocio
--      private.registrar_empleado(empresa de la conexion, unidad,
--      categoria, forma de pago, dni, nombres, apellido, ingreso,
--      opcionales), que devuelve (id, error); resultado_id = ese id
--      y la salida es (error, id, repetida, empleado_id) con
--      id = empleado_id.
--   2. editar_empleado_mcp: personal:escribir; negocio
--      private.editar_datos_empleado; resultado_id = el empleado y
--      la salida es (error, id, repetida, empleado_id) con
--      id = empleado_id.
--   3. cambiar_unidad_mcp: personal:escribir; negocio
--      private.cambiar_unidad_empleado; resultado_id = la asignacion
--      vigente abierta del empleado (empleado_unidad_negocio con
--      vigente_hasta null) y la salida (error, id, repetida,
--      empleado_id, unidad_id, vigente_desde).
--   4. cambiar_categoria_mcp: categorias:administrar; negocio
--      private.cambiar_categoria_empleado; resultado_id = la
--      asignacion vigente abierta y la salida (error, id, repetida,
--      empleado_id, categoria_id, vigente_desde).
--   5. guardar_horario_mcp: personal:escribir; negocio
--      private.guardar_horario_empleado; selecciona la vigencia
--      abierta resultante y la salida es (error, id, repetida,
--      horario_id, empleado_id, vigente_desde, semanas_ciclo) con
--      id = horario_id.
--   6. agregar_excepcion_horario_mcp: personal:escribir; negocio
--      private.excepcion_horario; selecciona la excepcion de la
--      vigencia abierta en la fecha y la salida es (error, id,
--      repetida, excepcion_id, horario_id, empleado_id, fecha) con
--      id = excepcion_id.
--   7. quitar_excepcion_horario_mcp: personal:escribir; captura la
--      excepcion previa antes del negocio
--      private.quitar_excepcion_horario (snapshot) y devuelve
--      (error, id, repetida, excepcion_id, empleado_id, fecha,
--      eliminada=true) con id = excepcion_id del snapshot.
-- Las selecciones posteriores al negocio exigen ademas que el
-- empleado y el destino pertenezcan a la empresa de la conexion; si
-- algo no calza se devuelve MCP-OPERACION-INCOMPLETA y el llamador
-- revierte el negocio junto con la reclamacion. Las auditorias
-- OK/REPETIDA las escribe private.auditar_operacion_mcp dentro de la
-- misma transaccion, con registro 'personal' (o 'categorias' en 4).

-- 1. Crear un empleado en la empresa de la conexion.
CREATE OR REPLACE FUNCTION private.crear_empleado_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_unidad bigint,
  p_categoria bigint,
  p_forma_pago bigint,
  p_dni text,
  p_nombres text,
  p_apellido text,
  p_fecha_ingreso date,
  p_opcionales jsonb
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'crear_empleado';
  v_sello text;
  v_conexion record;
  v_reclamo record;
  v_alta record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  v_sello := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_alta FROM private.registrar_empleado(
    v_conexion.empresa_id, p_unidad, p_categoria, p_forma_pago,
    p_dni, p_nombres, p_apellido, p_fecha_ingreso,
    coalesce(p_opcionales, '{}'::jsonb));
  IF v_alta.error IS NOT NULL THEN
    RETURN QUERY SELECT v_alta.error, NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;
  IF v_alta.id IS NULL THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_alta.id,
       pg_catalog.jsonb_build_object(
         'id', v_alta.id, 'empleado_id', v_alta.id)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_alta.id, false, v_alta.id;
END;
$$;
REVOKE ALL ON FUNCTION private.crear_empleado_mcp(
    bigint, text, text, uuid, bigint, bigint, bigint, text, text, text, date, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.crear_empleado_mcp(
    bigint, text, text, uuid, bigint, bigint, bigint, text, text, text, date, jsonb)
  TO rrhh_app;

-- 2. Editar los datos de un empleado de la empresa de la conexion.
CREATE OR REPLACE FUNCTION private.editar_empleado_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_cambios jsonb
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'editar_empleado';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_empleado record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint;
    RETURN;
  END IF;

  v_error := private.editar_datos_empleado(p_empleado, p_cambios);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  SELECT e.id INTO v_empleado
  FROM public.empleados AS e
  WHERE e.id = p_empleado AND e.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_empleado.id,
       pg_catalog.jsonb_build_object(
         'id', v_empleado.id, 'empleado_id', v_empleado.id)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_empleado.id, false, v_empleado.id;
END;
$$;
REVOKE ALL ON FUNCTION private.editar_empleado_mcp(
    bigint, text, text, uuid, bigint, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.editar_empleado_mcp(
    bigint, text, text, uuid, bigint, jsonb)
  TO rrhh_app;

-- 3. Cambiar la unidad de negocio vigente de un empleado.
CREATE OR REPLACE FUNCTION private.cambiar_unidad_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_destino bigint,
  p_inicio date,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  unidad_id bigint,
  vigente_desde date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'cambiar_unidad';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_asignacion record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'unidad_id')::bigint,
      (v_reclamo.resultado->>'vigente_desde')::date;
    RETURN;
  END IF;

  v_error := private.cambiar_unidad_empleado(p_empleado, p_destino, p_inicio, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT a.id, a.empleado_id, a.unidad_negocio_id, a.vigente_desde
    INTO v_asignacion
  FROM public.empleado_unidad_negocio AS a
  JOIN public.unidades_negocio AS u
    ON u.id = a.unidad_negocio_id
   AND u.empresa_id = v_conexion.empresa_id
  WHERE a.empleado_id = p_empleado AND a.vigente_hasta IS NULL;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_asignacion.id,
       pg_catalog.jsonb_build_object(
         'id', v_asignacion.id, 'empleado_id', v_asignacion.empleado_id,
         'unidad_id', v_asignacion.unidad_negocio_id,
         'vigente_desde', v_asignacion.vigente_desde)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_asignacion.id, false,
    v_asignacion.empleado_id, v_asignacion.unidad_negocio_id,
    v_asignacion.vigente_desde;
END;
$$;
REVOKE ALL ON FUNCTION private.cambiar_unidad_mcp(
    bigint, text, text, uuid, bigint, bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cambiar_unidad_mcp(
    bigint, text, text, uuid, bigint, bigint, date, text)
  TO rrhh_app;

-- 4. Cambiar la categoria vigente de un empleado.
CREATE OR REPLACE FUNCTION private.cambiar_categoria_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_destino bigint,
  p_inicio date,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  categoria_id bigint,
  vigente_desde date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'cambiar_categoria';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_asignacion record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'categorias:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'categorias');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'categoria_id')::bigint,
      (v_reclamo.resultado->>'vigente_desde')::date;
    RETURN;
  END IF;

  v_error := private.cambiar_categoria_empleado(p_empleado, p_destino, p_inicio, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT a.id, a.empleado_id, a.categoria_id, a.vigente_desde
    INTO v_asignacion
  FROM public.empleado_categorias AS a
  JOIN public.categorias AS c
    ON c.id = a.categoria_id
   AND c.empresa_id = v_conexion.empresa_id
  WHERE a.empleado_id = p_empleado AND a.vigente_hasta IS NULL;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_asignacion.id,
       pg_catalog.jsonb_build_object(
         'id', v_asignacion.id, 'empleado_id', v_asignacion.empleado_id,
         'categoria_id', v_asignacion.categoria_id,
         'vigente_desde', v_asignacion.vigente_desde)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'categorias');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_asignacion.id, false,
    v_asignacion.empleado_id, v_asignacion.categoria_id,
    v_asignacion.vigente_desde;
END;
$$;
REVOKE ALL ON FUNCTION private.cambiar_categoria_mcp(
    bigint, text, text, uuid, bigint, bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cambiar_categoria_mcp(
    bigint, text, text, uuid, bigint, bigint, date, text)
  TO rrhh_app;

-- 5. Guardar el horario vigente de un empleado.
CREATE OR REPLACE FUNCTION private.guardar_horario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_datos jsonb
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  horario_id bigint,
  empleado_id bigint,
  vigente_desde date,
  semanas_ciclo integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'guardar_horario';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_horario record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'horario_id')::bigint,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'vigente_desde')::date,
      (v_reclamo.resultado->>'semanas_ciclo')::integer;
    RETURN;
  END IF;

  v_error := private.guardar_horario_empleado(p_empleado, p_datos);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  SELECT h.id, h.empleado_id, h.vigente_desde,
         h.semanas_ciclo::integer AS semanas_ciclo_entero INTO v_horario
  FROM public.empleado_horarios AS h
  JOIN public.empleados AS e
    ON e.id = h.empleado_id
   AND e.empresa_id = v_conexion.empresa_id
  WHERE h.empleado_id = p_empleado AND h.vigente_hasta IS NULL;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_horario.id,
       pg_catalog.jsonb_build_object(
         'id', v_horario.id, 'horario_id', v_horario.id,
         'empleado_id', v_horario.empleado_id,
         'vigente_desde', v_horario.vigente_desde,
         'semanas_ciclo', v_horario.semanas_ciclo_entero)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::integer;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_horario.id, false,
    v_horario.id, v_horario.empleado_id, v_horario.vigente_desde,
    v_horario.semanas_ciclo_entero;
END;
$$;
REVOKE ALL ON FUNCTION private.guardar_horario_mcp(
    bigint, text, text, uuid, bigint, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_horario_mcp(
    bigint, text, text, uuid, bigint, jsonb)
  TO rrhh_app;

-- 6. Agregar (o reemplazar) una excepcion en el horario vigente.
CREATE OR REPLACE FUNCTION private.agregar_excepcion_horario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_fecha date,
  p_sin_jornada boolean,
  p_tramos jsonb
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  excepcion_id bigint,
  horario_id bigint,
  empleado_id bigint,
  fecha date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'agregar_excepcion_horario';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_excepcion record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'excepcion_id')::bigint,
      (v_reclamo.resultado->>'horario_id')::bigint,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'fecha')::date;
    RETURN;
  END IF;

  v_error := private.excepcion_horario(p_empleado, p_fecha, p_sin_jornada, p_tramos);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  SELECT x.id, x.horario_id, h.empleado_id, x.fecha INTO v_excepcion
  FROM public.empleado_horario_excepciones AS x
  JOIN public.empleado_horarios AS h
    ON h.id = x.horario_id AND h.vigente_hasta IS NULL
  JOIN public.empleados AS e
    ON e.id = h.empleado_id
   AND e.empresa_id = v_conexion.empresa_id
  WHERE h.empleado_id = p_empleado AND x.fecha = p_fecha;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_excepcion.id,
       pg_catalog.jsonb_build_object(
         'id', v_excepcion.id, 'excepcion_id', v_excepcion.id,
         'horario_id', v_excepcion.horario_id,
         'empleado_id', v_excepcion.empleado_id,
         'fecha', v_excepcion.fecha)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::bigint, NULL::date;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_excepcion.id, false,
    v_excepcion.id, v_excepcion.horario_id, v_excepcion.empleado_id,
    v_excepcion.fecha;
END;
$$;
REVOKE ALL ON FUNCTION private.agregar_excepcion_horario_mcp(
    bigint, text, text, uuid, bigint, date, boolean, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.agregar_excepcion_horario_mcp(
    bigint, text, text, uuid, bigint, date, boolean, jsonb)
  TO rrhh_app;

-- 7. Quitar una excepcion del horario vigente, con snapshot previo.
CREATE OR REPLACE FUNCTION private.quitar_excepcion_horario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_fecha date
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  excepcion_id bigint,
  empleado_id bigint,
  fecha date,
  eliminada boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'quitar_excepcion_horario';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_snapshot record;
  v_hay_snapshot boolean;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'excepcion_id')::bigint,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'fecha')::date,
      (v_reclamo.resultado->>'eliminada')::boolean;
    RETURN;
  END IF;

  -- Snapshot antes del negocio: tras quitar la fila ya no se puede
  -- leer, y el replay debe devolver estos mismos valores. La empresa
  -- de la conexion se exige en la lectura; si el snapshot no calza,
  -- el negocio que igual borre deja el intento en
  -- MCP-OPERACION-INCOMPLETA y el llamador revierte la transaccion.
  SELECT x.id, h.empleado_id, x.fecha INTO v_snapshot
  FROM public.empleado_horario_excepciones AS x
  JOIN public.empleado_horarios AS h
    ON h.id = x.horario_id AND h.vigente_hasta IS NULL
  JOIN public.empleados AS e
    ON e.id = h.empleado_id
   AND e.empresa_id = v_conexion.empresa_id
  WHERE h.empleado_id = p_empleado AND x.fecha = p_fecha;
  v_hay_snapshot := FOUND;

  v_error := private.quitar_excepcion_horario(p_empleado, p_fecha);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;
  IF NOT v_hay_snapshot THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_snapshot.id,
       pg_catalog.jsonb_build_object(
         'id', v_snapshot.id, 'excepcion_id', v_snapshot.id,
         'empleado_id', v_snapshot.empleado_id,
         'fecha', v_snapshot.fecha, 'eliminada', true)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_snapshot.id, false,
    v_snapshot.id, v_snapshot.empleado_id, v_snapshot.fecha, true;
END;
$$;
REVOKE ALL ON FUNCTION private.quitar_excepcion_horario_mcp(
    bigint, text, text, uuid, bigint, date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.quitar_excepcion_horario_mcp(
    bigint, text, text, uuid, bigint, date)
  TO rrhh_app;
