-- TK-89: escrituras MCP acotadas sobre la fundacion de conexiones
-- (20261213120000), la evidencia de sesion web (20261213130000), el
-- resolver (20261213140000), las operaciones propias
-- (20261213150000), el limite/auditoria (20261213160000) y la primera
-- escritura idempotente (20261213170000). Solo SQL: sin endpoint ni TS.
-- Solo rrhh_app ejecuta los wrappers publicados; los helpers privados
-- no tienen EXECUTE para ningun rol de la API (solo los corren los
-- wrappers SECURITY DEFINER).
--
-- Contrato de transaccion (lo cumple el llamador, igual que en
-- 20261213170000): cada wrapper devuelve error NULL solo cuando, en la
-- MISMA transaccion, la clave quedo reclamada en
-- private.conexion_mcp_operaciones, el negocio privado se ejecuto, el
-- resultado minimal quedo guardado en la fila de la operacion y la
-- auditoria OK quedo registrada. Ante CUALQUIER error no nulo el
-- llamador revierte la transaccion completa (en TS, el adaptador
-- Drizzle lanza el codigo dentro de su transaccion): la reclamacion,
-- el negocio y cualquier auditoria de ese intento desaparecen.
--
-- Helpers privados compartidos:
--   * _validar_sello_escritura_mcp: el mismo sello que
--     guardar_dia_calendario_mcp (clave de 8 a 128 caracteres
--     [A-Za-z0-9][A-Za-z0-9._-]*, huella hex64 en minusculas y
--     correlacion uuid real no nula ni de ceros). Devuelve el codigo
--     MCP-* correspondiente o NULL si el sello es valido.
--   * _reclamar_operacion_mcp: inserta la fila de la operacion ANTES
--     del negocio. Si la unicidad (conexion, operacion, clave) salta,
--     relee la fila: otra huella, otro usuario/empresa o una fila sin
--     resultado es CONFLICTO (el negocio no se ejecuta); la misma
--     huella es REPETIDA y devuelve resultado_id y resultado guardados.
--   * _completar_operacion_mcp: guarda resultado_id y resultado
--     minimal en la fila reclamada. Exige coherencia con el check
--     conexion_mcp_operaciones_resultado_coherente (ambos null o
--     ambos no null); las siete operaciones tienen id natural (el dia,
--     la carga, la hora adicional, la falta o la solicitud), asi que
--     el check de 20261213170000 no se toca.
-- Las auditorias OK/REPETIDA las sigue escribiendo
-- private.auditar_operacion_mcp dentro de la misma transaccion.
--
-- Wrappers (todos validan el sello, exigen
-- private.exigir_escritura_conexion_mcp con su permiso exacto, reclaman
-- antes del negocio y nunca guardan payload ni resultado sensible):
--   1. corregir_dia_calendario_mcp: feriados:administrar;
--      negocio private.corregir_calendario_empresa; resultado
--      (id, fecha, nombre, tipo) del dia de la empresa de la conexion.
--   2. eliminar_dia_calendario_mcp: feriados:administrar; negocio
--      private.eliminar_calendario_empresa; snapshot del dia tomado
--      antes del negocio, con eliminado=true.
--   3. guardar_carga_horas_mcp: horas:cargar; negocio
--      private.guardar_carga_horas; resultado (id de la carga desde
--      cargas_horarias unida al periodo de la empresa de la conexion,
--      empleado_id, anio, mes, horas). El motivo no se guarda.
--   4. guardar_horas_adicionales_mcp: horas:cargar; negocio
--      private.guardar_horas_adicionales; selecciona la fila exacta
--      por la unicidad (empleado, fecha, modo, minutos, tramo).
--   5. registrar_falta_mcp: faltas:registrar; negocio
--      private.registrar_falta; selecciona la fila exacta por
--      (empleado, tipo, desde, hasta).
--   6. revisar_justificacion_mcp: faltas:revisar; negocio
--      private.revisar_justificacion; captura el check_violation
--      FAL-PERIODO-PAGADO del trigger de periodo pagado y lo devuelve
--      como error (el llamador revierte la reclamacion). El motivo no
--      se devuelve ni se guarda en el resultado.
--   7. cancelar_solicitud_vacaciones_mcp: vacaciones:solicitar;
--      negocio private.cancelar_solicitud_vacaciones; selecciona la
--      solicitud de la empresa de la conexion.

CREATE OR REPLACE FUNCTION private._validar_sello_escritura_mcp(
  p_clave text,
  p_huella text,
  p_correlacion uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF coalesce(p_clave, '') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$' THEN
    RETURN 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA';
  END IF;
  IF coalesce(p_huella, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN 'MCP-HUELLA-INVALIDA';
  END IF;
  IF p_correlacion IS NULL
     OR p_correlacion = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RETURN 'MCP-CORRELACION-INVALIDA';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private._validar_sello_escritura_mcp(text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE OR REPLACE FUNCTION private._reclamar_operacion_mcp(
  p_conexion bigint,
  p_operacion text,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_usuario uuid,
  p_empresa bigint
)
RETURNS TABLE (
  estado text,
  operacion_id bigint,
  resultado_id bigint,
  resultado jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_operacion_id bigint;
  v_existente record;
BEGIN
  BEGIN
    INSERT INTO private.conexion_mcp_operaciones
      (conexion_id, operacion, clave_idempotencia, usuario_id, empresa_id,
       huella_payload, correlacion_id)
    VALUES
      (p_conexion, p_operacion, p_clave, p_usuario,
       p_empresa, p_huella, p_correlacion)
    RETURNING conexion_mcp_operaciones.id INTO v_operacion_id;
    RETURN QUERY SELECT 'NUEVA'::text, v_operacion_id, NULL::bigint, NULL::jsonb;
    RETURN;
  EXCEPTION WHEN unique_violation THEN
    SELECT o.* INTO v_existente
    FROM private.conexion_mcp_operaciones AS o
    WHERE o.conexion_id = p_conexion
      AND o.operacion = p_operacion
      AND o.clave_idempotencia = p_clave;
    IF NOT FOUND
       OR v_existente.huella_payload IS DISTINCT FROM p_huella
       OR v_existente.usuario_id IS DISTINCT FROM p_usuario
       OR v_existente.empresa_id IS DISTINCT FROM p_empresa
       OR v_existente.resultado_id IS NULL
       OR v_existente.resultado IS NULL THEN
      RETURN QUERY SELECT 'CONFLICTO'::text, NULL::bigint, NULL::bigint, NULL::jsonb;
      RETURN;
    END IF;
    RETURN QUERY SELECT 'REPETIDA'::text, v_existente.id,
      v_existente.resultado_id, v_existente.resultado;
    RETURN;
  END;
END;
$$;
REVOKE ALL ON FUNCTION private._reclamar_operacion_mcp(
    bigint, text, text, text, uuid, uuid, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE OR REPLACE FUNCTION private._completar_operacion_mcp(
  p_operacion_id bigint,
  p_resultado_id bigint,
  p_resultado jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_operacion_id IS NULL
     OR (p_resultado_id IS NULL) <> (p_resultado IS NULL) THEN
    RETURN false;
  END IF;
  UPDATE private.conexion_mcp_operaciones AS o
     SET resultado_id = p_resultado_id,
         resultado = p_resultado,
         actualizado_en = pg_catalog.statement_timestamp()
   WHERE o.id = p_operacion_id;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION private._completar_operacion_mcp(bigint, bigint, jsonb)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- 1. Corregir un dia del calendario de la empresa de la conexion.
CREATE OR REPLACE FUNCTION private.corregir_dia_calendario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_id bigint,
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
  c_operacion constant text := 'corregir_dia_calendario';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_dia record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::date, NULL::text, NULL::text;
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

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'fecha')::date,
      v_reclamo.resultado->>'nombre',
      v_reclamo.resultado->>'tipo';
    RETURN;
  END IF;

  v_error := private.corregir_calendario_empresa(p_id, p_nombre, p_tipo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  SELECT c.id, c.fecha, c.nombre, c.tipo::text AS tipo_texto INTO v_dia
  FROM public.calendario_empresa AS c
  WHERE c.id = p_id AND c.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_dia.id,
       pg_catalog.jsonb_build_object(
         'id', v_dia.id, 'fecha', v_dia.fecha,
         'nombre', v_dia.nombre, 'tipo', v_dia.tipo_texto)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text;
    RETURN;
  END IF;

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
REVOKE ALL ON FUNCTION private.corregir_dia_calendario_mcp(
    bigint, text, text, uuid, bigint, text, public.calendario_tipo)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.corregir_dia_calendario_mcp(
    bigint, text, text, uuid, bigint, text, public.calendario_tipo)
  TO rrhh_app;

-- 2. Eliminar un dia del calendario, con snapshot previo al negocio.
CREATE OR REPLACE FUNCTION private.eliminar_dia_calendario_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_id bigint
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  fecha date,
  nombre text,
  tipo text,
  eliminado boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'eliminar_dia_calendario';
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
      NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'fecha')::date,
      v_reclamo.resultado->>'nombre',
      v_reclamo.resultado->>'tipo',
      (v_reclamo.resultado->>'eliminado')::boolean;
    RETURN;
  END IF;

  -- Snapshot antes del negocio: tras eliminar la fila ya no se puede
  -- leer, y el replay debe devolver estos mismos valores.
  SELECT c.id, c.fecha, c.nombre, c.tipo::text AS tipo_texto
    INTO v_snapshot
  FROM public.calendario_empresa AS c
  WHERE c.id = p_id AND c.empresa_id = v_conexion.empresa_id;
  v_hay_snapshot := FOUND;

  v_error := private.eliminar_calendario_empresa(p_id);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  IF NOT v_hay_snapshot THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_snapshot.id,
       pg_catalog.jsonb_build_object(
         'id', v_snapshot.id, 'fecha', v_snapshot.fecha,
         'nombre', v_snapshot.nombre, 'tipo', v_snapshot.tipo_texto,
         'eliminado', true)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::date, NULL::text, NULL::text, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_snapshot.id, false,
    v_snapshot.fecha, v_snapshot.nombre, v_snapshot.tipo_texto, true;
END;
$$;
REVOKE ALL ON FUNCTION private.eliminar_dia_calendario_mcp(
    bigint, text, text, uuid, bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.eliminar_dia_calendario_mcp(
    bigint, text, text, uuid, bigint)
  TO rrhh_app;

-- 3. Guardar la carga de horas de un empleado en un periodo.
CREATE OR REPLACE FUNCTION private.guardar_carga_horas_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_anio integer,
  p_mes integer,
  p_horas numeric,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  anio integer,
  mes integer,
  horas numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'guardar_carga_horas';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_carga record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'horas:cargar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint,
      NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint,
      NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'horas');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint,
        NULL::integer, NULL::integer, NULL::numeric;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'anio')::integer,
      (v_reclamo.resultado->>'mes')::integer,
      (v_reclamo.resultado->>'horas')::numeric;
    RETURN;
  END IF;

  v_error := private.guardar_carga_horas(p_empleado, p_anio, p_mes, p_horas, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  SELECT c.id, c.empleado_id, per.anio, per.mes, c.horas INTO v_carga
  FROM public.cargas_horarias AS c
  JOIN public.periodos_liquidacion AS per ON per.id = c.periodo_id
  WHERE c.empleado_id = p_empleado
    AND per.anio = p_anio AND per.mes = p_mes
    AND per.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint,
      NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_carga.id,
       pg_catalog.jsonb_build_object(
         'id', v_carga.id, 'empleado_id', v_carga.empleado_id,
         'anio', v_carga.anio, 'mes', v_carga.mes, 'horas', v_carga.horas)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint,
      NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'horas');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint,
      NULL::integer, NULL::integer, NULL::numeric;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_carga.id, false,
    v_carga.empleado_id, v_carga.anio::integer, v_carga.mes::integer, v_carga.horas;
END;
$$;
REVOKE ALL ON FUNCTION private.guardar_carga_horas_mcp(
    bigint, text, text, uuid, bigint, integer, integer, numeric, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_carga_horas_mcp(
    bigint, text, text, uuid, bigint, integer, integer, numeric, text)
  TO rrhh_app;

-- 4. Guardar horas adicionales (minutos o tramo) de un empleado.
CREATE OR REPLACE FUNCTION private.guardar_horas_adicionales_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_fecha date,
  p_modo text,
  p_minutos smallint,
  p_tramo_desde smallint,
  p_tramo_hasta smallint,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  fecha date,
  modo text,
  minutos smallint,
  tramo_desde smallint,
  tramo_hasta smallint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'guardar_horas_adicionales';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_hora record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'horas:cargar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'horas');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::date, NULL::text,
        NULL::smallint, NULL::smallint, NULL::smallint;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'fecha')::date,
      v_reclamo.resultado->>'modo',
      (v_reclamo.resultado->>'minutos')::smallint,
      (v_reclamo.resultado->>'tramo_desde')::smallint,
      (v_reclamo.resultado->>'tramo_hasta')::smallint;
    RETURN;
  END IF;

  v_error := private.guardar_horas_adicionales(
    p_empleado, p_fecha, p_modo, p_minutos, p_tramo_desde, p_tramo_hasta, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  SELECT h.id, h.empleado_id, h.fecha, h.modo::text AS modo_texto,
         h.minutos, h.tramo_desde, h.tramo_hasta INTO v_hora
  FROM public.horas_adicionales AS h
  WHERE h.empleado_id = p_empleado
    AND h.fecha = p_fecha
    AND h.modo::text = p_modo
    AND h.minutos IS NOT DISTINCT FROM p_minutos
    AND h.tramo_desde IS NOT DISTINCT FROM p_tramo_desde
    AND h.tramo_hasta IS NOT DISTINCT FROM p_tramo_hasta;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_hora.id,
       pg_catalog.jsonb_build_object(
         'id', v_hora.id, 'empleado_id', v_hora.empleado_id,
         'fecha', v_hora.fecha, 'modo', v_hora.modo_texto,
         'minutos', v_hora.minutos, 'tramo_desde', v_hora.tramo_desde,
         'tramo_hasta', v_hora.tramo_hasta)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'horas');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::date, NULL::text,
      NULL::smallint, NULL::smallint, NULL::smallint;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_hora.id, false,
    v_hora.empleado_id, v_hora.fecha, v_hora.modo_texto,
    v_hora.minutos, v_hora.tramo_desde, v_hora.tramo_hasta;
END;
$$;
REVOKE ALL ON FUNCTION private.guardar_horas_adicionales_mcp(
    bigint, text, text, uuid, bigint, date, text, smallint, smallint, smallint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.guardar_horas_adicionales_mcp(
    bigint, text, text, uuid, bigint, date, text, smallint, smallint, smallint, text)
  TO rrhh_app;

-- 5. Registrar una falta de un empleado.
CREATE OR REPLACE FUNCTION private.registrar_falta_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_tipo bigint,
  p_desde date,
  p_hasta date
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  tipo_falta_id bigint,
  desde date,
  hasta date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'registrar_falta';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_falta record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'faltas:registrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'faltas');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::date;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'tipo_falta_id')::bigint,
      (v_reclamo.resultado->>'desde')::date,
      (v_reclamo.resultado->>'hasta')::date;
    RETURN;
  END IF;

  v_error := private.registrar_falta(p_empleado, p_tipo, p_desde, p_hasta);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  SELECT f.id, f.empleado_id, f.tipo_falta_id,
         f.fecha_desde AS desde, f.fecha_hasta AS hasta INTO v_falta
  FROM public.faltas AS f
  WHERE f.empleado_id = p_empleado
    AND f.tipo_falta_id = p_tipo
    AND f.fecha_desde = p_desde
    AND f.fecha_hasta = p_hasta;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_falta.id,
       pg_catalog.jsonb_build_object(
         'id', v_falta.id, 'empleado_id', v_falta.empleado_id,
         'tipo_falta_id', v_falta.tipo_falta_id,
         'desde', v_falta.desde, 'hasta', v_falta.hasta)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'faltas');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::date, NULL::date;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_falta.id, false,
    v_falta.empleado_id, v_falta.tipo_falta_id, v_falta.desde, v_falta.hasta;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_falta_mcp(
    bigint, text, text, uuid, bigint, bigint, date, date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_falta_mcp(
    bigint, text, text, uuid, bigint, bigint, date, date)
  TO rrhh_app;

-- 6. Revisar la justificacion de una falta (aprobar o rechazar).
CREATE OR REPLACE FUNCTION private.revisar_justificacion_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_falta bigint,
  p_aprobar boolean,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  estado text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'revisar_justificacion';
  v_sello text;
  v_error text;
  v_mensaje text;
  v_conexion record;
  v_reclamo record;
  v_falta record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'faltas:revisar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'faltas');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::text;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      v_reclamo.resultado->>'estado';
    RETURN;
  END IF;

  BEGIN
    v_error := private.revisar_justificacion(p_falta, p_aprobar, p_motivo);
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS v_mensaje = MESSAGE_TEXT;
    IF v_mensaje = 'FAL-PERIODO-PAGADO' THEN
      RETURN QUERY SELECT 'FAL-PERIODO-PAGADO'::text,
        NULL::bigint, false, NULL::bigint, NULL::text;
      RETURN;
    END IF;
    RAISE;
  END;
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT f.id, f.empleado_id, f.estado_justificacion::text AS estado_texto
    INTO v_falta
  FROM public.faltas AS f
  JOIN public.empleados AS e ON e.id = f.empleado_id
  WHERE f.id = p_falta AND e.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_falta.id,
       pg_catalog.jsonb_build_object(
         'id', v_falta.id, 'empleado_id', v_falta.empleado_id,
         'estado', v_falta.estado_texto)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'faltas');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_falta.id, false,
    v_falta.empleado_id, v_falta.estado_texto;
END;
$$;
REVOKE ALL ON FUNCTION private.revisar_justificacion_mcp(
    bigint, text, text, uuid, bigint, boolean, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.revisar_justificacion_mcp(
    bigint, text, text, uuid, bigint, boolean, text)
  TO rrhh_app;

-- 7. Cancelar una solicitud de vacaciones.
CREATE OR REPLACE FUNCTION private.cancelar_solicitud_vacaciones_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_solicitud bigint,
  p_comentario text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  estado text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'cancelar_solicitud_vacaciones';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_solicitud record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'vacaciones:solicitar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'vacaciones');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::text;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      v_reclamo.resultado->>'estado';
    RETURN;
  END IF;

  v_error := private.cancelar_solicitud_vacaciones(p_solicitud, p_comentario);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT s.id, s.empleado_id, s.estado::text AS estado_texto
    INTO v_solicitud
  FROM public.solicitudes_vacaciones AS s
  JOIN public.empleados AS e ON e.id = s.empleado_id
  WHERE s.id = p_solicitud AND e.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_solicitud.id,
       pg_catalog.jsonb_build_object(
         'id', v_solicitud.id, 'empleado_id', v_solicitud.empleado_id,
         'estado', v_solicitud.estado_texto)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'vacaciones');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_solicitud.id, false,
    v_solicitud.empleado_id, v_solicitud.estado_texto;
END;
$$;
REVOKE ALL ON FUNCTION private.cancelar_solicitud_vacaciones_mcp(
    bigint, text, text, uuid, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cancelar_solicitud_vacaciones_mcp(
    bigint, text, text, uuid, bigint, text)
  TO rrhh_app;
