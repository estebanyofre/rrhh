-- TK-89: confirmaciones humanas obligatorias para escrituras MCP
-- sensibles (baja de empleado, registro y anulacion de sancion) sobre
-- la fundacion de conexiones (20261213120000), la evidencia de sesion
-- web (20261213130000), el limite/auditoria (20261213160000), la
-- primera escritura idempotente (20261213170000), las escrituras
-- acotadas (20261213180000) y las de legajo (20261213190000), de las
-- que se reutilizan sin redefinirlos _validar_sello_escritura_mcp,
-- _reclamar_operacion_mcp, _completar_operacion_mcp,
-- exigir_escritura_conexion_mcp y auditar_operacion_mcp. Solo SQL:
-- sin endpoint ni TS. Ninguna tabla queda accesible en directo;
-- rrhh_app solo ejecuta las nueve funciones publicadas y ningun
-- helper privado tiene EXECUTE para la API.
--
-- Flujo obligatorio (ningun paso saltea al humano):
--   1) MCP prepara: preparar_baja_mcp, preparar_registro_sancion_mcp
--      o preparar_anulacion_sancion_mcp reclaman su operacion
--      preparar_registrar_baja / preparar_registrar_sancion /
--      preparar_anular_sancion, crean UNA confirmacion PENDIENTE con
--      el resumen que vera la web, completan la operacion con el
--      resultado minimal (confirmacion_id, expira_en, resumen) y
--      auditan OK, todo en la transaccion del llamador. No ejecutan
--      ningun negocio. El modelo recibe solo el confirmacion_id: no
--      hay token secreto que guardar ni que acertar.
--   2) La web lista (listar_confirmaciones_mcp_pendientes), confirma
--      o rechaza (confirmar_confirmacion_mcp /
--      rechazar_confirmacion_mcp) solo con un actor RRHH o ADMIN
--      activo de la empresa exacta de la confirmacion.
--   3) MCP ejecuta: registrar_baja_mcp, registrar_sancion_mcp o
--      anular_sancion_mcp reclaman su operacion ejecutar_registrar_baja
--      / ejecutar_registrar_sancion / ejecutar_anular_sancion, exigen
--      el permiso (y RRHH para anular), consumen la confirmacion vigen-
--      te y recien entonces corren el negocio privado, completan la
--      operacion y auditan OK, todo en la misma transaccion.
--
-- Contrato de transaccion (lo cumple el llamador, igual que en las
-- migraciones previas): una llamada devuelve error NULL solo cuando,
-- en la MISMA transaccion, la operacion quedo reclamada y completada,
-- la confirmacion paso por el paso que correspondia y la auditoria
-- quedo registrada. Ante CUALQUIER error no nulo el llamador revierte
-- la transaccion completa: reclamacion, creacion o consumo de la
-- confirmacion, negocio y auditoria de ese intento desaparecen
-- juntos (un error del negocio, por ejemplo, no consume la confirma-
-- cion; en pgTAP eso se simula con SAVEPOINT/ROLLBACK TO SAVEPOINT).
--
-- Huella de objetivo: al preparar se guarda, junto a la huella del
-- payload, una segunda huella calculada desde la DB actual sobre el
-- objetivo que el negocio va a tocar. Al ejecutar se recalcula: si el
-- objetivo cambio entre la aprobacion humana y la ejecucion (empleado,
-- asignaciones vigentes o forma de pago; nivel o su vigencia; sancion
-- y sus datos), o si el payload no es el preparado, la ejecucion se
-- rechaza sin consumir y sin tocar el negocio. Helpers privados:
--   * _huella_canonica_mcp(jsonb): SHA-256 hex del texto canonico.
--   * _huella_objetivo_baja_mcp(empresa, empleado): empleado activo
--     (sin egreso) de la empresa, su ingreso, su forma de pago y la
--     unidad y categoria vigentes abiertas con su vigente_desde.
--   * _huella_objetivo_registro_sancion_mcp(empresa, empleado, nivel):
--     empleado activo de la empresa mas el nivel activo de la misma
--     empresa con codigo, nombre, peso y vigencia en meses.
--   * _huella_objetivo_anulacion_sancion_mcp(empresa, sancion):
--     sancion VIGENTE de un empleado de la empresa con nivel, fechas,
--     titulo, descripcion, vencimiento e impuesta_por.
--   * _consumir_confirmacion_mcp(confirmacion, conexion, usuario,
--     empresa, operacion, huella_payload, huella_objetivo,
--     operacion_id): bloquea la confirmacion FOR UPDATE y la consume
--     solo si calzan conexion/usuario/empresa (la tupla de la
--     conexion), la operacion de confirmacion, ambas huellas, esta
--     CONFIRMADA, no consumida y no vencida; al consumir deja
--     estado CONSUMIDA, consumida_en y operacion_id = la operacion
--     ejecutar_* recien reclamada (que tambien se revalida).
--   Los tres de objetivo devuelven NULL si el objetivo no existe, no
--   es de la empresa o no esta vigente segun su regla.
--
-- Resumenes guardados (lo unico que ve quien aprueba; sin DNI):
--   * baja: {empleadoId, nombreCompleto, fechaEgreso, motivo}.
--   * registro: {empleadoId, nombreCompleto, nivelId, nivelCodigo,
--     nivelNombre, fechaHecho, fechaAplicacion, titulo, descripcion}.
--   * anulacion: {sancionId, empleadoId, nombreCompleto, nivelId,
--     nivelCodigo, nivelNombre, titulo, fechaHecho, fechaAplicacion,
--     vencimiento, estado, motivo}.
-- El solicitante del listado es el titular de la conexion
-- (nombres + apellido), nunca su email.
--
-- Codigos: los de la puerta de escritura y del sello de las
-- migraciones previas (AUT-*, MCP-CLAVE-IDEMPOTENCIA-INVALIDA,
-- MCP-HUELLA-INVALIDA, MCP-CORRELACION-INVALIDA,
-- MCP-IDEMPOTENCIA-CONFLICTO, MCP-OPERACION-INCOMPLETA,
-- MCP-AUDITORIA-FALLIDA) y los del negocio privado tal cual.
-- MCP-CONFIRMACION-INVALIDA es el codigo generico y unico de toda
-- confirmacion que no sirve para el intento: inexistente, de otra
-- conexion/usuario/empresa/operacion, huella de payload u objetivo
-- distinta, objetivo actual invalido, o estado que no es el que el
-- paso exige (PENDIENTE para aprobar/rechazar, CONFIRMADA no vencida
-- para ejecutar). Confirmar/rechazar devuelve ademas
-- AUT-SIN-PERMISO (sin actor o perfil fuera de RRHH/ADMIN) y
-- AUT-FUERA-DE-ALCANCE (empresa exacta del actor distinta).

CREATE TABLE private.conexion_mcp_confirmaciones (
  id bigint GENERATED ALWAYS AS IDENTITY,
  conexion_id bigint NOT NULL
    REFERENCES private.conexiones_mcp (id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL,
  empresa_id bigint NOT NULL,
  operacion text NOT NULL,
  huella_payload text NOT NULL,
  huella_objetivo text NOT NULL,
  resumen jsonb NOT NULL,
  estado text NOT NULL DEFAULT 'PENDIENTE',
  creada_en timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  expira_en timestamptz NOT NULL
    DEFAULT pg_catalog.statement_timestamp() + interval '30 minutes',
  confirmada_por uuid REFERENCES public.usuarios (id),
  confirmada_en timestamptz,
  rechazada_por uuid REFERENCES public.usuarios (id),
  rechazada_en timestamptz,
  consumida_en timestamptz,
  operacion_id bigint,
  CONSTRAINT conexion_mcp_confirmaciones_pk PRIMARY KEY (id),
  CONSTRAINT conexion_mcp_confirmaciones_membresia_fk
    FOREIGN KEY (empresa_id, usuario_id)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT conexion_mcp_confirmaciones_operacion_fk
    FOREIGN KEY (operacion_id)
    REFERENCES private.conexion_mcp_operaciones (id) ON DELETE SET NULL,
  CONSTRAINT conexion_mcp_confirmaciones_operacion_valida CHECK (
    operacion IN ('registrar_baja', 'registrar_sancion', 'anular_sancion')
  ),
  CONSTRAINT conexion_mcp_confirmaciones_huella_payload_formato CHECK (
    huella_payload ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT conexion_mcp_confirmaciones_huella_objetivo_formato CHECK (
    huella_objetivo ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT conexion_mcp_confirmaciones_resumen_objeto CHECK (
    pg_catalog.jsonb_typeof(resumen) = 'object'
  ),
  CONSTRAINT conexion_mcp_confirmaciones_estado_valido CHECK (
    estado IN ('PENDIENTE', 'CONFIRMADA', 'RECHAZADA', 'CONSUMIDA')
  ),
  CONSTRAINT conexion_mcp_confirmaciones_estado_coherente CHECK (
    (estado = 'PENDIENTE'
      AND confirmada_por IS NULL AND confirmada_en IS NULL
      AND rechazada_por IS NULL AND rechazada_en IS NULL
      AND consumida_en IS NULL)
    OR (estado = 'CONFIRMADA'
      AND confirmada_por IS NOT NULL AND confirmada_en IS NOT NULL
      AND rechazada_por IS NULL AND rechazada_en IS NULL
      AND consumida_en IS NULL)
    OR (estado = 'RECHAZADA'
      AND rechazada_por IS NOT NULL AND rechazada_en IS NOT NULL
      AND confirmada_por IS NULL AND confirmada_en IS NULL
      AND consumida_en IS NULL)
    OR (estado = 'CONSUMIDA'
      AND confirmada_por IS NOT NULL AND confirmada_en IS NOT NULL
      AND rechazada_por IS NULL AND rechazada_en IS NULL
      AND consumida_en IS NOT NULL)
  )
);
CREATE INDEX conexion_mcp_confirmaciones_empresa_estado_expira_idx
  ON private.conexion_mcp_confirmaciones (empresa_id, estado, expira_en);
CREATE INDEX conexion_mcp_confirmaciones_conexion_creada_idx
  ON private.conexion_mcp_confirmaciones (conexion_id, creada_en DESC);
CREATE INDEX conexion_mcp_confirmaciones_operacion_idx
  ON private.conexion_mcp_confirmaciones (operacion_id)
  WHERE operacion_id IS NOT NULL;
ALTER TABLE private.conexion_mcp_confirmaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.conexion_mcp_confirmaciones
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Huella canonica compartida por los objetivos (solo la usan los
-- helpers de abajo, dentro de funciones SECURITY DEFINER).
CREATE OR REPLACE FUNCTION private._huella_canonica_mcp(p_datos jsonb)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(p_datos::text, 'UTF8')), 'hex')
$$;
REVOKE ALL ON FUNCTION private._huella_canonica_mcp(jsonb)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Objetivo de una baja: empleado activo de la empresa con ingreso,
-- forma de pago y unidad/categoria vigentes abiertas.
CREATE OR REPLACE FUNCTION private._huella_objetivo_baja_mcp(
  p_empresa bigint,
  p_empleado bigint
)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_empleado record;
  v_unidad record;
  v_categoria record;
BEGIN
  IF p_empresa IS NULL OR p_empleado IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT e.id, e.fecha_ingreso, e.fecha_egreso, e.forma_pago_default_id
    INTO v_empleado
  FROM public.empleados AS e
  WHERE e.id = p_empleado
    AND e.empresa_id = p_empresa
    AND e.fecha_egreso IS NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT a.unidad_negocio_id, a.vigente_desde INTO v_unidad
  FROM public.empleado_unidad_negocio AS a
  WHERE a.empleado_id = p_empleado AND a.vigente_hasta IS NULL;
  SELECT a.categoria_id, a.vigente_desde INTO v_categoria
  FROM public.empleado_categorias AS a
  WHERE a.empleado_id = p_empleado AND a.vigente_hasta IS NULL;
  RETURN private._huella_canonica_mcp(pg_catalog.jsonb_build_object(
    'operacion', 'registrar_baja',
    'empresa_id', p_empresa,
    'empleado_id', v_empleado.id,
    'fecha_ingreso', v_empleado.fecha_ingreso,
    'fecha_egreso', v_empleado.fecha_egreso,
    'forma_pago_id', v_empleado.forma_pago_default_id,
    'unidad_negocio_id', v_unidad.unidad_negocio_id,
    'unidad_vigente_desde', v_unidad.vigente_desde,
    'categoria_id', v_categoria.categoria_id,
    'categoria_vigente_desde', v_categoria.vigente_desde));
END;
$$;
REVOKE ALL ON FUNCTION private._huella_objetivo_baja_mcp(bigint, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Objetivo de un registro de sancion: empleado activo de la empresa
-- mas el nivel activo de la misma empresa con su vigencia.
CREATE OR REPLACE FUNCTION private._huella_objetivo_registro_sancion_mcp(
  p_empresa bigint,
  p_empleado bigint,
  p_nivel bigint
)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_empleado record;
  v_nivel record;
BEGIN
  IF p_empresa IS NULL OR p_empleado IS NULL OR p_nivel IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT e.id, e.fecha_ingreso, e.fecha_egreso, e.forma_pago_default_id
    INTO v_empleado
  FROM public.empleados AS e
  WHERE e.id = p_empleado
    AND e.empresa_id = p_empresa
    AND e.fecha_egreso IS NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT n.id, n.codigo, n.nombre, n.peso_riesgo, n.vigencia_meses
    INTO v_nivel
  FROM public.niveles_sancion AS n
  WHERE n.id = p_nivel
    AND n.empresa_id = p_empresa
    AND n.activo;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN private._huella_canonica_mcp(pg_catalog.jsonb_build_object(
    'operacion', 'registrar_sancion',
    'empresa_id', p_empresa,
    'empleado_id', v_empleado.id,
    'fecha_ingreso', v_empleado.fecha_ingreso,
    'fecha_egreso', v_empleado.fecha_egreso,
    'forma_pago_id', v_empleado.forma_pago_default_id,
    'nivel_sancion_id', v_nivel.id,
    'nivel_codigo', v_nivel.codigo,
    'nivel_nombre', v_nivel.nombre,
    'nivel_peso_riesgo', v_nivel.peso_riesgo,
    'nivel_vigencia_meses', v_nivel.vigencia_meses));
END;
$$;
REVOKE ALL ON FUNCTION private._huella_objetivo_registro_sancion_mcp(
    bigint, bigint, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Objetivo de una anulacion: sancion VIGENTE de la empresa con el
-- empleado, el nivel y todos los datos que la web va a ver.
CREATE OR REPLACE FUNCTION private._huella_objetivo_anulacion_sancion_mcp(
  p_empresa bigint,
  p_sancion bigint
)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_sancion record;
BEGIN
  IF p_empresa IS NULL OR p_sancion IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT s.id, s.empleado_id, s.nivel_sancion_id, s.fecha_hecho,
         s.fecha_aplicacion, s.titulo, s.descripcion, s.vencimiento_en,
         s.estado::text AS estado_texto, s.impuesta_por,
         n.codigo AS nivel_codigo, n.nombre AS nivel_nombre
    INTO v_sancion
  FROM public.sanciones AS s
  JOIN public.empleados AS e
    ON e.id = s.empleado_id AND e.empresa_id = p_empresa
  JOIN public.niveles_sancion AS n
    ON n.id = s.nivel_sancion_id AND n.empresa_id = p_empresa
  WHERE s.id = p_sancion AND s.estado = 'VIGENTE';
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN private._huella_canonica_mcp(pg_catalog.jsonb_build_object(
    'operacion', 'anular_sancion',
    'empresa_id', p_empresa,
    'sancion_id', v_sancion.id,
    'empleado_id', v_sancion.empleado_id,
    'nivel_sancion_id', v_sancion.nivel_sancion_id,
    'nivel_codigo', v_sancion.nivel_codigo,
    'nivel_nombre', v_sancion.nivel_nombre,
    'fecha_hecho', v_sancion.fecha_hecho,
    'fecha_aplicacion', v_sancion.fecha_aplicacion,
    'titulo', v_sancion.titulo,
    'descripcion', v_sancion.descripcion,
    'vencimiento_en', v_sancion.vencimiento_en,
    'estado', v_sancion.estado_texto,
    'impuesta_por', v_sancion.impuesta_por));
END;
$$;
REVOKE ALL ON FUNCTION private._huella_objetivo_anulacion_sancion_mcp(
    bigint, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Validar y consumir en un paso, con la fila bloqueada: cualquier
-- descalce (incluidas las huellas, el estado y el vencimiento) deja
-- todo como estaba y devuelve el codigo generico unico.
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
     OR p_operacion NOT IN ('registrar_baja', 'registrar_sancion', 'anular_sancion')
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

-- Preparar una baja: PENDIENTE con resumen sin DNI. El replay devuelve
-- el mismo id, vencimiento y resumen desde la operacion completada.
CREATE OR REPLACE FUNCTION private.preparar_baja_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_fecha_egreso date,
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
  c_operacion constant text := 'preparar_registrar_baja';
  v_sello text;
  v_error text;
  v_conexion record;
  v_empleado record;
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

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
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
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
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

  v_huella_objetivo := private._huella_objetivo_baja_mcp(
    v_conexion.empresa_id, p_empleado);
  IF v_huella_objetivo IS NULL THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  SELECT e.nombres, e.apellido INTO v_empleado
  FROM public.empleados AS e
  WHERE e.id = p_empleado AND e.empresa_id = v_conexion.empresa_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  v_resumen := pg_catalog.jsonb_build_object(
    'empleadoId', p_empleado,
    'nombreCompleto', pg_catalog.btrim(v_empleado.nombres || ' ' || v_empleado.apellido),
    'fechaEgreso', p_fecha_egreso,
    'motivo', pg_catalog.btrim(coalesce(p_motivo, '')));

  INSERT INTO private.conexion_mcp_confirmaciones
    (conexion_id, usuario_id, empresa_id, operacion, huella_payload,
     huella_objetivo, resumen, estado, creada_en, expira_en)
  VALUES
    (p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
     'registrar_baja', p_huella, v_huella_objetivo, v_resumen,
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
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_confirmacion_id, false, v_expira, v_resumen;
END;
$$;
REVOKE ALL ON FUNCTION private.preparar_baja_mcp(
    bigint, text, text, uuid, bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.preparar_baja_mcp(
    bigint, text, text, uuid, bigint, date, text)
  TO rrhh_app;

-- Preparar un registro de sancion: PENDIENTE con empleado y nivel.
CREATE OR REPLACE FUNCTION private.preparar_registro_sancion_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_empleado bigint,
  p_nivel bigint,
  p_hecho date,
  p_aplicacion date,
  p_titulo text,
  p_descripcion text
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
  c_operacion constant text := 'preparar_registrar_sancion';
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

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'sanciones:registrar');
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
      c_operacion, 'REPETIDA', p_correlacion, 'sanciones');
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

  v_huella_objetivo := private._huella_objetivo_registro_sancion_mcp(
    v_conexion.empresa_id, p_empleado, p_nivel);
  IF v_huella_objetivo IS NULL THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  SELECT e.nombres, e.apellido, n.id AS nivel_id, n.codigo AS nivel_codigo,
         n.nombre AS nivel_nombre
    INTO v_objetivo
  FROM public.empleados AS e
  JOIN public.niveles_sancion AS n
    ON n.empresa_id = v_conexion.empresa_id
  WHERE e.id = p_empleado
    AND e.empresa_id = v_conexion.empresa_id
    AND n.id = p_nivel;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  v_resumen := pg_catalog.jsonb_build_object(
    'empleadoId', p_empleado,
    'nombreCompleto', pg_catalog.btrim(v_objetivo.nombres || ' ' || v_objetivo.apellido),
    'nivelId', v_objetivo.nivel_id,
    'nivelCodigo', v_objetivo.nivel_codigo,
    'nivelNombre', v_objetivo.nivel_nombre,
    'fechaHecho', p_hecho,
    'fechaAplicacion', p_aplicacion,
    'titulo', pg_catalog.btrim(coalesce(p_titulo, '')),
    'descripcion', NULLIF(pg_catalog.btrim(coalesce(p_descripcion, '')), ''));

  INSERT INTO private.conexion_mcp_confirmaciones
    (conexion_id, usuario_id, empresa_id, operacion, huella_payload,
     huella_objetivo, resumen, estado, creada_en, expira_en)
  VALUES
    (p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
     'registrar_sancion', p_huella, v_huella_objetivo, v_resumen,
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
    c_operacion, 'OK', p_correlacion, 'sanciones');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_confirmacion_id, false, v_expira, v_resumen;
END;
$$;
REVOKE ALL ON FUNCTION private.preparar_registro_sancion_mcp(
    bigint, text, text, uuid, bigint, bigint, date, date, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.preparar_registro_sancion_mcp(
    bigint, text, text, uuid, bigint, bigint, date, date, text, text)
  TO rrhh_app;

-- Preparar una anulacion: exige ademas el perfil RRHH, igual que el
-- negocio privado (el ADMIN tiene el permiso pero no anula).
CREATE OR REPLACE FUNCTION private.preparar_anulacion_sancion_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_sancion bigint,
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
  c_operacion constant text := 'preparar_anular_sancion';
  v_sello text;
  v_error text;
  v_usuario uuid := private.usuario_actual();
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

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'sanciones:anular');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS c
    WHERE c.id = v_usuario AND c.perfil = 'RRHH'
      AND c.usuario_activo AND c.perfil_activo
  ) THEN
    RETURN QUERY SELECT 'AUT-SIN-PERMISO'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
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
      c_operacion, 'REPETIDA', p_correlacion, 'sanciones');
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

  v_huella_objetivo := private._huella_objetivo_anulacion_sancion_mcp(
    v_conexion.empresa_id, p_sancion);
  IF v_huella_objetivo IS NULL THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  SELECT s.empleado_id, s.nivel_sancion_id, s.titulo, s.fecha_hecho,
         s.fecha_aplicacion, s.vencimiento_en, s.estado::text AS estado_texto,
         e.nombres, e.apellido, n.codigo AS nivel_codigo,
         n.nombre AS nivel_nombre
    INTO v_objetivo
  FROM public.sanciones AS s
  JOIN public.empleados AS e
    ON e.id = s.empleado_id AND e.empresa_id = v_conexion.empresa_id
  JOIN public.niveles_sancion AS n
    ON n.id = s.nivel_sancion_id AND n.empresa_id = v_conexion.empresa_id
  WHERE s.id = p_sancion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONFIRMACION-INVALIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;
  v_resumen := pg_catalog.jsonb_build_object(
    'sancionId', p_sancion,
    'empleadoId', v_objetivo.empleado_id,
    'nombreCompleto', pg_catalog.btrim(v_objetivo.nombres || ' ' || v_objetivo.apellido),
    'nivelId', v_objetivo.nivel_sancion_id,
    'nivelCodigo', v_objetivo.nivel_codigo,
    'nivelNombre', v_objetivo.nivel_nombre,
    'titulo', v_objetivo.titulo,
    'fechaHecho', v_objetivo.fecha_hecho,
    'fechaAplicacion', v_objetivo.fecha_aplicacion,
    'vencimiento', v_objetivo.vencimiento_en,
    'estado', v_objetivo.estado_texto,
    'motivo', pg_catalog.btrim(coalesce(p_motivo, '')));

  INSERT INTO private.conexion_mcp_confirmaciones
    (conexion_id, usuario_id, empresa_id, operacion, huella_payload,
     huella_objetivo, resumen, estado, creada_en, expira_en)
  VALUES
    (p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
     'anular_sancion', p_huella, v_huella_objetivo, v_resumen,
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
    c_operacion, 'OK', p_correlacion, 'sanciones');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::timestamptz, NULL::jsonb;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_confirmacion_id, false, v_expira, v_resumen;
END;
$$;
REVOKE ALL ON FUNCTION private.preparar_anulacion_sancion_mcp(
    bigint, text, text, uuid, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.preparar_anulacion_sancion_mcp(
    bigint, text, text, uuid, bigint, text)
  TO rrhh_app;

-- Listado web: PENDIENTE y CONFIRMADA no vencidas de la empresa exacta,
-- solo para un actor RRHH/ADMIN activo. Sin email del solicitante.
CREATE OR REPLACE FUNCTION private.listar_confirmaciones_mcp_pendientes()
RETURNS TABLE (
  id bigint,
  conexion_id bigint,
  usuario_id uuid,
  solicitante text,
  operacion text,
  estado text,
  resumen jsonb,
  creada_en timestamptz,
  expira_en timestamptz,
  confirmada_en timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    c.id,
    c.conexion_id,
    c.usuario_id,
    pg_catalog.btrim(u.nombres || ' ' || u.apellido),
    c.operacion,
    c.estado,
    c.resumen,
    c.creada_en,
    c.expira_en,
    c.confirmada_en
  FROM private.conexion_mcp_confirmaciones AS c
  JOIN public.usuarios AS u ON u.id = c.usuario_id
  WHERE c.empresa_id = private._empresa_mcp_exacta()
    AND c.estado IN ('PENDIENTE', 'CONFIRMADA')
    AND c.expira_en > pg_catalog.statement_timestamp()
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS actor
      WHERE actor.id = private.usuario_actual()
        AND actor.perfil IN ('RRHH', 'ADMIN')
        AND actor.usuario_activo AND actor.perfil_activo
    )
  ORDER BY c.creada_en DESC, c.id DESC
$$;
REVOKE ALL ON FUNCTION private.listar_confirmaciones_mcp_pendientes()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_confirmaciones_mcp_pendientes()
  TO rrhh_app;

-- Confirmacion web: solo PENDIENTE no vencida de la empresa exacta,
-- con la fila bloqueada. Devuelve el codigo de error o NULL.
CREATE OR REPLACE FUNCTION private.confirmar_confirmacion_mcp(p_confirmacion bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_confirmacion record;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF p_confirmacion IS NULL THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  SELECT c.* INTO v_confirmacion
  FROM private.conexion_mcp_confirmaciones AS c
  WHERE c.id = p_confirmacion
  FOR UPDATE OF c;
  IF NOT FOUND THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  IF private._empresa_mcp_exacta() IS DISTINCT FROM v_confirmacion.empresa_id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.id = v_usuario
      AND actor.perfil IN ('RRHH', 'ADMIN')
      AND actor.usuario_activo AND actor.perfil_activo
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF v_confirmacion.estado <> 'PENDIENTE'
     OR v_confirmacion.expira_en <= pg_catalog.statement_timestamp() THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  UPDATE private.conexion_mcp_confirmaciones AS c
     SET estado = 'CONFIRMADA',
         confirmada_por = v_usuario,
         confirmada_en = pg_catalog.statement_timestamp()
   WHERE c.id = p_confirmacion AND c.estado = 'PENDIENTE';
  IF NOT FOUND THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.confirmar_confirmacion_mcp(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.confirmar_confirmacion_mcp(bigint)
  TO rrhh_app;

-- Rechazo web: mismas reglas que la confirmacion, estado RECHAZADA.
CREATE OR REPLACE FUNCTION private.rechazar_confirmacion_mcp(p_confirmacion bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_confirmacion record;
BEGIN
  IF v_usuario IS NULL THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF p_confirmacion IS NULL THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  SELECT c.* INTO v_confirmacion
  FROM private.conexion_mcp_confirmaciones AS c
  WHERE c.id = p_confirmacion
  FOR UPDATE OF c;
  IF NOT FOUND THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  IF private._empresa_mcp_exacta() IS DISTINCT FROM v_confirmacion.empresa_id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.id = v_usuario
      AND actor.perfil IN ('RRHH', 'ADMIN')
      AND actor.usuario_activo AND actor.perfil_activo
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF v_confirmacion.estado <> 'PENDIENTE'
     OR v_confirmacion.expira_en <= pg_catalog.statement_timestamp() THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  UPDATE private.conexion_mcp_confirmaciones AS c
     SET estado = 'RECHAZADA',
         rechazada_por = v_usuario,
         rechazada_en = pg_catalog.statement_timestamp()
   WHERE c.id = p_confirmacion AND c.estado = 'PENDIENTE';
  IF NOT FOUND THEN
    RETURN 'MCP-CONFIRMACION-INVALIDA';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.rechazar_confirmacion_mcp(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.rechazar_confirmacion_mcp(bigint)
  TO rrhh_app;

-- Ejecutar una baja confirmada: consume antes del negocio, dentro de
-- la misma transaccion; un error del negocio revierte todo al llamador.
CREATE OR REPLACE FUNCTION private.registrar_baja_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_confirmacion bigint,
  p_empleado bigint,
  p_fecha_egreso date,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'ejecutar_registrar_baja';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_huella_objetivo text;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'personal:escribir');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text, NULL::bigint, false;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'personal');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text, NULL::bigint, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true;
    RETURN;
  END IF;

  v_huella_objetivo := private._huella_objetivo_baja_mcp(
    v_conexion.empresa_id, p_empleado);
  v_error := private._consumir_confirmacion_mcp(
    p_confirmacion, p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    'registrar_baja', p_huella, v_huella_objetivo, v_reclamo.operacion_id);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false;
    RETURN;
  END IF;

  v_error := private.registrar_baja_empleado(p_empleado, p_fecha_egreso, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false;
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.empleados AS e
    WHERE e.id = p_empleado AND e.empresa_id = v_conexion.empresa_id
  ) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, p_empleado,
       pg_catalog.jsonb_build_object('id', p_empleado, 'empleado_id', p_empleado)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'personal');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, p_empleado, false;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_baja_mcp(
    bigint, text, text, uuid, bigint, bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_baja_mcp(
    bigint, text, text, uuid, bigint, bigint, date, text)
  TO rrhh_app;

-- Ejecutar un registro de sancion confirmado, seleccionando la fila
-- exacta recien creada por su clave natural completa.
CREATE OR REPLACE FUNCTION private.registrar_sancion_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_confirmacion bigint,
  p_empleado bigint,
  p_nivel bigint,
  p_hecho date,
  p_aplicacion date,
  p_titulo text,
  p_descripcion text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'ejecutar_registrar_sancion';
  v_sello text;
  v_error text;
  v_conexion record;
  v_reclamo record;
  v_huella_objetivo text;
  v_sancion record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'sanciones:registrar');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text, NULL::bigint, false;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'sanciones');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text, NULL::bigint, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true;
    RETURN;
  END IF;

  v_huella_objetivo := private._huella_objetivo_registro_sancion_mcp(
    v_conexion.empresa_id, p_empleado, p_nivel);
  v_error := private._consumir_confirmacion_mcp(
    p_confirmacion, p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    'registrar_sancion', p_huella, v_huella_objetivo, v_reclamo.operacion_id);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false;
    RETURN;
  END IF;

  v_error := private.registrar_sancion(
    p_empleado, p_nivel, p_hecho, p_aplicacion, p_titulo, p_descripcion);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false;
    RETURN;
  END IF;

  SELECT s.id INTO v_sancion
  FROM public.sanciones AS s
  JOIN public.empleados AS e
    ON e.id = s.empleado_id AND e.empresa_id = v_conexion.empresa_id
  WHERE s.empleado_id = p_empleado
    AND s.nivel_sancion_id = p_nivel
    AND s.fecha_hecho = p_hecho
    AND s.fecha_aplicacion = p_aplicacion
    AND s.titulo = pg_catalog.btrim(coalesce(p_titulo, ''))
    AND s.descripcion IS NOT DISTINCT FROM
        NULLIF(pg_catalog.btrim(coalesce(p_descripcion, '')), '')
  ORDER BY s.id DESC
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_sancion.id,
       pg_catalog.jsonb_build_object('id', v_sancion.id, 'empleado_id', p_empleado)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'sanciones');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text, NULL::bigint, false;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_sancion.id, false;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_sancion_mcp(
    bigint, text, text, uuid, bigint, bigint, bigint, date, date, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_sancion_mcp(
    bigint, text, text, uuid, bigint, bigint, bigint, date, date, text, text)
  TO rrhh_app;

-- Ejecutar una anulacion confirmada: permiso y perfil RRHH antes de
-- reclamar, consumo antes del negocio, estado ANULADA al completar.
CREATE OR REPLACE FUNCTION private.anular_sancion_mcp(
  p_conexion bigint,
  p_clave text,
  p_huella text,
  p_correlacion uuid,
  p_confirmacion bigint,
  p_sancion bigint,
  p_motivo text
)
RETURNS TABLE (
  error text,
  id bigint,
  repetida boolean,
  estado text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_operacion constant text := 'ejecutar_anular_sancion';
  v_sello text;
  v_error text;
  v_usuario uuid := private.usuario_actual();
  v_conexion record;
  v_reclamo record;
  v_huella_objetivo text;
  v_sancion record;
  v_auditado boolean;
BEGIN
  v_sello := private._validar_sello_escritura_mcp(p_clave, p_huella, p_correlacion);
  IF v_sello IS NOT NULL THEN
    RETURN QUERY SELECT v_sello, NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  v_error := private.exigir_escritura_conexion_mcp(p_conexion, 'sanciones:anular');
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::text;
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS c
    WHERE c.id = v_usuario AND c.perfil = 'RRHH'
      AND c.usuario_activo AND c.perfil_activo
  ) THEN
    RETURN QUERY SELECT 'AUT-SIN-PERMISO'::text, NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  SELECT con.usuario_id, con.empresa_id INTO v_conexion
  FROM private.conexiones_mcp AS con
  WHERE con.id = p_conexion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-CONEXION-NO-AUTORIZADA'::text,
      NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  SELECT * INTO v_reclamo FROM private._reclamar_operacion_mcp(
    p_conexion, c_operacion, p_clave, p_huella, p_correlacion,
    v_conexion.usuario_id, v_conexion.empresa_id);
  IF v_reclamo.estado = 'CONFLICTO' THEN
    RETURN QUERY SELECT 'MCP-IDEMPOTENCIA-CONFLICTO'::text,
      NULL::bigint, false, NULL::text;
    RETURN;
  END IF;
  IF v_reclamo.estado = 'REPETIDA' THEN
    v_auditado := private.auditar_operacion_mcp(
      p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
      c_operacion, 'REPETIDA', p_correlacion, 'sanciones');
    IF NOT coalesce(v_auditado, false) THEN
      RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
        NULL::bigint, false, NULL::text;
      RETURN;
    END IF;
    RETURN QUERY SELECT NULL::text, v_reclamo.resultado_id, true,
      v_reclamo.resultado->>'estado';
    RETURN;
  END IF;

  v_huella_objetivo := private._huella_objetivo_anulacion_sancion_mcp(
    v_conexion.empresa_id, p_sancion);
  v_error := private._consumir_confirmacion_mcp(
    p_confirmacion, p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    'anular_sancion', p_huella, v_huella_objetivo, v_reclamo.operacion_id);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  v_error := private.anular_sancion(p_sancion, p_motivo);
  IF v_error IS NOT NULL THEN
    RETURN QUERY SELECT v_error, NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  SELECT s.id, s.estado::text AS estado_texto INTO v_sancion
  FROM public.sanciones AS s
  JOIN public.empleados AS e
    ON e.id = s.empleado_id AND e.empresa_id = v_conexion.empresa_id
  WHERE s.id = p_sancion;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  IF NOT private._completar_operacion_mcp(
       v_reclamo.operacion_id, v_sancion.id,
       pg_catalog.jsonb_build_object('id', v_sancion.id, 'estado', v_sancion.estado_texto)) THEN
    RETURN QUERY SELECT 'MCP-OPERACION-INCOMPLETA'::text,
      NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  v_auditado := private.auditar_operacion_mcp(
    p_conexion, v_conexion.usuario_id, v_conexion.empresa_id,
    c_operacion, 'OK', p_correlacion, 'sanciones');
  IF NOT coalesce(v_auditado, false) THEN
    RETURN QUERY SELECT 'MCP-AUDITORIA-FALLIDA'::text,
      NULL::bigint, false, NULL::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT NULL::text, v_sancion.id, false, v_sancion.estado_texto;
END;
$$;
REVOKE ALL ON FUNCTION private.anular_sancion_mcp(
    bigint, text, text, uuid, bigint, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.anular_sancion_mcp(
    bigint, text, text, uuid, bigint, bigint, text)
  TO rrhh_app;

-- Resumen mínimo para cerrar la transacción desde Drizzle tras anular:
-- rrhh_app no tiene SELECT directo sobre sanciones.
CREATE OR REPLACE FUNCTION private.sancion_resumen_mcp(p_sancion bigint)
RETURNS TABLE (empleado_id bigint, estado text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.empleado_id, s.estado::text
  FROM public.sanciones AS s
  JOIN public.empleados AS e ON e.id = s.empleado_id
  WHERE s.id = p_sancion
    AND e.empresa_id = private.empresa_activa_id()
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS c
      WHERE c.usuario_activo AND c.perfil_activo
        AND ('sanciones:anular' = ANY(c.permisos) OR 'disciplina:leer' = ANY(c.permisos))
    )
$$;
REVOKE ALL ON FUNCTION private.sancion_resumen_mcp(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.sancion_resumen_mcp(bigint)
  TO rrhh_app;
