-- TK-89: confirmar feriado por MCP con aprobacion web obligatoria
-- (UC-76) y justificar una falta por MCP solo con texto cuando la
-- condicion guardada en la falta no exige certificado (UC-18). Solo
-- SQL: sin endpoint ni TS. Se reutilizan sin redefinirlos
-- _validar_sello_escritura_mcp, _reclamar_operacion_mcp,
-- _completar_operacion_mcp, exigir_escritura_conexion_mcp y
-- auditar_operacion_mcp de las migraciones previas; solo rrhh_app
-- ejecuta las tres funciones publicadas y ningun helper privado
-- tiene EXECUTE para la API.
--
-- Confirmar feriado sigue el flujo de confirmaciones humanas de
-- 20261213220000: el CHECK de operaciones y la lista de
-- _consumir_confirmacion_mcp se amplian con 'confirmar_feriado' y:
--   1) private.preparar_confirmacion_feriado_mcp reclaman la
--      operacion 'preparar_confirmar_feriado' y crean la confirmacion
--      PENDIENTE con operacion 'confirmar_feriado'. No ejecutan el
--      negocio private.guardar_confirmacion_feriado ni crean ninguna
--      public.feriado_confirmaciones.
--   2) La web la aprueba o rechaza con las funciones existentes
--      listar_confirmaciones_mcp_pendientes /
--      confirmar_confirmacion_mcp / rechazar_confirmacion_mcp.
--   3) private.confirmar_feriado_mcp reclaman la operacion
--      'ejecutar_confirmar_feriado', consumen la confirmacion con
--      ambas huellas y recien entonces corren el negocio.
-- La huella de objetivo (_huella_objetivo_confirmacion_feriado_mcp)
-- es el SHA-256 canonico del dia del calendario (id, empresa, fecha,
-- nombre, tipo) y del empleado (id, empresa, ingreso, egreso) activo
-- en esa fecha; NULL si el dia o el empleado no existen, son de otra
-- empresa o el empleado no estaba activo en la fecha. Se calcula al
-- preparar y se recalcula al ejecutar: si el objetivo cambio entre
-- la aprobacion y la ejecucion, no hay consumo ni negocio. El estado
-- devuelto se deriva de los tramos guardados tras el negocio:
-- CONFIRMADA_CON_TRABAJO con tramos, CONFIRMADA_SIN_TRABAJO sin
-- tramos. El replay de ejecutar devuelve el resultado guardado sin
-- reconsumir.
--
-- Justificar (UC-18) no usa confirmacion humana: private.
-- justificar_falta_mcp reclama antes la operacion 'justificar_falta'
-- y, dentro de la misma transaccion, consulta
-- private.falta_para_justificar(falta). Sin fila devuelve
-- AUT-FUERA-DE-ALCANCE; si la falta exige certificado devuelve
-- MCP-CERTIFICADO-REQUERIDO sin correr negocio (el llamador revierte
-- la reclamacion, igual que ante cualquier error). Si no exige,
-- llama private.justificar_falta(falta, texto) con los defaults del
-- negocio (sin ruta ni archivo: MCP nunca recibe adjuntos) y deja
-- que el negocio devuelva su codigo cuando el estado no es
-- justiciable.
--
-- Contrato de transaccion (lo cumple el llamador, igual que en las
-- migraciones previas): una llamada devuelve error NULL solo cuando,
-- en la MISMA transaccion, la operacion quedo reclamada y completada
-- y la auditoria quedo registrada. Ante CUALQUIER error no nulo el
-- llamador revierte la transaccion completa: reclamacion, consumo de
-- la confirmacion, negocio y auditoria de ese intento desaparecen
-- juntos.

ALTER TABLE private.conexion_mcp_confirmaciones
  DROP CONSTRAINT IF EXISTS conexion_mcp_confirmaciones_operacion_valida;
ALTER TABLE private.conexion_mcp_confirmaciones
  ADD CONSTRAINT conexion_mcp_confirmaciones_operacion_valida CHECK (
    operacion IN ('registrar_baja', 'registrar_sancion', 'anular_sancion',
                  'confirmar_feriado')
  );

-- La misma lista del CHECK rige el consumo: se amplia el validador
-- compartido sin cambiar su contrato (mismo cuerpo, mismo codigo
-- generico ante cualquier descalce).
CREATE OR REPLACE FUNCTION private._consumir_confirmacion_mcp(
  p_confirmacion bigint,
  p_conexion bigint,
  p_usuario uuid,
  p_empresa bigint,
  p_operacion text,
  p_huella_payload text,
  p_huella_objetivo text,
  p_operacion_id bigint
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_confirmacion record;
BEGIN
  IF p_confirmacion IS NULL OR p_conexion IS NULL OR p_usuario IS NULL
     OR p_empresa IS NULL OR p_operacion_id IS NULL
     OR p_operacion NOT IN ('registrar_baja', 'registrar_sancion', 'anular_sancion',
                            'confirmar_feriado')
     OR coalesce(p_huella_payload, '') !~ '^[0-9a-f]{64}$'
     OR coalesce(p_huella_objetivo, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;

  SELECT c.* INTO v_confirmacion
  FROM private.conexion_mcp_confirmaciones AS c
  WHERE c.id = p_confirmacion
  FOR UPDATE OF c;
  IF NOT FOUND
     OR v_confirmacion.conexion_id IS DISTINCT FROM p_conexion
     OR v_confirmacion.usuario_id IS DISTINCT FROM p_usuario
     OR v_confirmacion.empresa_id IS DISTINCT FROM p_empresa
     OR v_confirmacion.operacion IS DISTINCT FROM p_operacion
     OR v_confirmacion.huella_payload IS DISTINCT FROM p_huella_payload
     OR v_confirmacion.huella_objetivo IS DISTINCT FROM p_huella_objetivo
     OR v_confirmacion.estado <> 'CONFIRMADA'
     OR v_confirmacion.consumida_en IS NOT NULL
     OR v_confirmacion.expira_en <= pg_catalog.statement_timestamp() THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.conexion_mcp_operaciones AS o
    WHERE o.id = p_operacion_id
      AND o.conexion_id = p_conexion
      AND o.usuario_id = p_usuario
      AND o.empresa_id = p_empresa
      AND o.operacion = 'ejecutar_' || p_operacion
  ) THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;

  UPDATE private.conexion_mcp_confirmaciones AS c
     SET estado = 'CONSUMIDA',
         consumida_en = pg_catalog.statement_timestamp(),
         operacion_id = p_operacion_id
   WHERE c.id = p_confirmacion
     AND c.estado = 'CONFIRMADA';
  IF NOT FOUND THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private._consumir_confirmacion_mcp(
    bigint, bigint, uuid, bigint, text, text, text, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Objetivo de una confirmacion de feriado: dia del calendario de la
-- empresa mas empleado de la empresa activo en la fecha del dia.
CREATE OR REPLACE FUNCTION private._huella_objetivo_confirmacion_feriado_mcp(
  p_empresa bigint,
  p_empleado bigint,
  p_calendario bigint
)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_calendario record;
  v_empleado record;
BEGIN
  IF p_empresa IS NULL OR p_empleado IS NULL OR p_calendario IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT c.id, c.empresa_id, c.fecha, c.nombre, c.tipo::text AS tipo_texto
    INTO v_calendario
  FROM public.calendario_empresa AS c
  WHERE c.id = p_calendario
    AND c.empresa_id = p_empresa;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT e.id, e.empresa_id, e.fecha_ingreso, e.fecha_egreso
    INTO v_empleado
  FROM public.empleados AS e
  WHERE e.id = p_empleado
    AND e.empresa_id = p_empresa;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF v_empleado.fecha_ingreso > v_calendario.fecha
     OR (v_empleado.fecha_egreso IS NOT NULL
         AND v_empleado.fecha_egreso < v_calendario.fecha) THEN
    RETURN NULL;
  END IF;
  RETURN private._huella_canonica_mcp(pg_catalog.jsonb_build_object(
    'operacion', 'confirmar_feriado',
    'empresa_id', p_empresa,
    'calendario_id', v_calendario.id,
    'calendario_empresa_id', v_calendario.empresa_id,
    'calendario_fecha', v_calendario.fecha,
    'calendario_nombre', v_calendario.nombre,
    'calendario_tipo', v_calendario.tipo_texto,
    'empleado_id', v_empleado.id,
    'empleado_empresa_id', v_empleado.empresa_id,
    'empleado_fecha_ingreso', v_empleado.fecha_ingreso,
    'empleado_fecha_egreso', v_empleado.fecha_egreso));
END;
$$;
REVOKE ALL ON FUNCTION private._huella_objetivo_confirmacion_feriado_mcp(
    bigint, bigint, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Preparar una confirmacion de feriado: PENDIENTE con el resumen que
-- vera la web, sin crear la confirmacion publica ni correr negocio.
-- El replay devuelve el mismo id, vencimiento y resumen guardados.
CREATE OR REPLACE FUNCTION private.preparar_confirmacion_feriado_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_calendario bigint,
  p_tramos jsonb,
  p_motivo text
)
RETURNS TABLE (
  error text,
  confirmacion_id bigint,
  repetida boolean,
  expira_en timestamptz,
  resumen jsonb
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'preparar_confirmar_feriado';
  v_sello text;
  v_error text;
  v_conexion record;
  v_objetivo record;
  v_huella_objetivo text;
  v_resumen jsonb;
  v_creada timestamptz := pg_catalog.statement_timestamp();
  v_expira timestamptz;
  v_reclamo record;
  v_confirmacion_id bigint;
  v_auditado boolean;
BEGIN
  v_expira := v_creada + interval '30 minutes';
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text,
      (v_reclamo.resultado->>'confirmacion_id')::bigint, true,
      (v_reclamo.resultado->>'expira_en')::timestamptz,
      v_reclamo.resultado->'resumen';
    RETURN;
  END IF;

  v_huella_objetivo := private._huella_objetivo_confirmacion_feriado_mcp(
    v_conexion.empresa_id, p_empleado, p_calendario);
  IF v_huella_objetivo IS NULL THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  SELECT e.nombres, e.apellido, c.fecha, c.nombre,
         c.tipo::text AS tipo_texto
    INTO v_objetivo
  FROM public.empleados AS e
  JOIN public.calendario_empresa AS c
    ON c.empresa_id = v_conexion.empresa_id
  WHERE e.id = p_empleado
    AND e.empresa_id = v_conexion.empresa_id
    AND c.id = p_calendario;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  v_resumen := pg_catalog.jsonb_build_object(
    'empleadoId', p_empleado,
    'nombreCompleto', pg_catalog.btrim(v_objetivo.nombres || ' ' || v_objetivo.apellido),
    'calendarioId', p_calendario,
    'fecha', v_objetivo.fecha,
    'nombre', v_objetivo.nombre,
    'tipo', v_objetivo.tipo_texto,
    'tramos', p_tramos,
    'motivo', pg_catalog.btrim(coalesce(p_motivo, '')));

  INSERT INTO private.conexion_mcp_confirmaciones
    (conexion_id, usuario_id, empresa_id, operacion, huella_payload,
     huella_objetivo, resumen, estado, creada_en, expira_en)
  VALUES
    (p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
     'confirmar_feriado', p_huella, v_huella_objetivo, v_resumen,
     'PENDIENTE', v_creada, v_expira)
  RETURNING conexion_mcp_confirmaciones.id INTO v_confirmacion_id;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_confirmacion_id,
       pg_catalog.jsonb_build_object(
         'confirmacion_id', v_confirmacion_id,
         'expira_en', v_expira,
         'resumen', v_resumen)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_confirmacion_id, false, v_expira, v_resumen;
END;
$$;
REVOKE ALL ON FUNCTION private.preparar_confirmacion_feriado_mcp(
    bigint, text, text, uuid, bigint, bigint, jsonb, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.preparar_confirmacion_feriado_mcp(
    bigint, text, text, uuid, bigint, bigint, jsonb, text)
  TO rrhh_app;

-- Ejecutar una confirmacion de feriado aprobada en la web: reclama,
-- exige el permiso, consume con ambas huellas y recien entonces
-- corre el negocio privado dentro de la misma transaccion.
CREATE OR REPLACE FUNCTION private.confirmar_feriado_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_confirmacion bigint,
  p_empleado bigint,
  p_calendario bigint,
  p_tramos jsonb,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  calendario_id bigint,
  estado text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'ejecutar_confirmar_feriado';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_huella_objetivo text;
  v_confirmacion record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'feriados:administrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'calendario');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::text;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      (v_reclamo.resultado->>'empleado_id')::bigint,
      (v_reclamo.resultado->>'calendario_id')::bigint,
      v_reclamo.resultado->>'estado';
    RETURN;
  END IF;

  v_huella_objetivo := private._huella_objetivo_confirmacion_feriado_mcp(
    v_conexion.empresa_id, p_empleado, p_calendario);
  v_error := private._consumir_confirmacion_mcp(
    p_confirmacion, p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    'confirmar_feriado', p_huella, v_huella_objetivo, v_reclamo.operacion_id);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_error := private.guardar_confirmacion_feriado(
    p_empleado, p_calendario, p_tramos, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false,
      NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  SELECT f.id,
         CASE WHEN EXISTS (
                SELECT 1 FROM public.feriado_confirmacion_tramos AS t
                WHERE t.confirmacion_id = f.id
              ) THEN 'CONFIRMADA_CON_TRABAJO'::text
              ELSE 'CONFIRMADA_SIN_TRABAJO'::text END AS estado_texto
    INTO v_confirmacion
  FROM public.feriado_confirmaciones AS f
  JOIN public.calendario_empresa AS c
    ON c.id = f.calendario_id AND c.empresa_id = v_conexion.empresa_id
  WHERE f.empleado_id = p_empleado
    AND f.calendario_id = p_calendario;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_confirmacion.id,
       pg_catalog.jsonb_build_object(
         'id', v_confirmacion.id,
         'empleado_id', p_empleado,
         'calendario_id', p_calendario,
         'estado', v_confirmacion.estado_texto)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'calendario');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::bigint, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_confirmacion.id, false,
    p_empleado, p_calendario, v_confirmacion.estado_texto;
END;
$$;
REVOKE ALL ON FUNCTION private.confirmar_feriado_mcp(
    bigint, text, text, uuid, bigint, bigint, bigint, jsonb, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.confirmar_feriado_mcp(
    bigint, text, text, uuid, bigint, bigint, bigint, jsonb, text)
  TO rrhh_app;

-- Justificar una falta por MCP solo con texto: reclama antes de
-- mirar la falta, corta si exige certificado y nunca acepta ruta ni
-- archivo (el negocio se llama con sus defaults, sin adjunto).
CREATE OR REPLACE FUNCTION private.justificar_falta_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_falta bigint,
  p_texto text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  empleado_id bigint,
  estado text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'justificar_falta';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_exige_certificado boolean;
  v_estado_previo text;
  v_falta record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'faltas:justificar');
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

  SELECT o."exigeCertificado", o.estado
    INTO v_exige_certificado, v_estado_previo
  FROM private.falta_para_justificar(p_falta) AS o;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'AUT-FUERA-DE-ALCANCE'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;
  IF coalesce(v_exige_certificado, false) THEN
    RETURN QUERY SELECT 'MCP-CERTIFICADO-REQUERIDO'::text,
      NULL::bigint, false, NULL::bigint, NULL::text;
    RETURN;
  END IF;

  v_error := private.justificar_falta(p_falta, p_texto);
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
         'id', v_falta.id,
         'empleado_id', v_falta.empleado_id,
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
REVOKE ALL ON FUNCTION private.justificar_falta_mcp(
    bigint, text, text, uuid, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.justificar_falta_mcp(
    bigint, text, text, uuid, bigint, text)
  TO rrhh_app;
