-- TK-88: conservacion de documentos del legajo y certificados de
-- faltas, sin vencimiento automatico ni politica de conservacion en la
-- base: un bloqueo solo nace y muere por decision manual de un actor
-- ADMIN/RRHH de la empresa exacta del documento (con el permiso del
-- modulo segun el tipo), siempre con motivo (1..500 tras trim). Las
-- copias en el servidor quedan fuera de la aplicacion.
--
-- Un bloqueo activo frena el borrado en dos fases de UC-79:
-- preparar_borrado_documento devuelve DOC-CONSERVACION y
-- confirmar_borrado_documento devuelve false sin auditar ni borrar,
-- aunque el bloqueo se registre con el borrado ya pendiente. Los
-- listados existentes solo agregan bloqueadoConservacion=true cuando
-- hay bloqueo activo (sin la clave en false, igual que
-- borradoPendiente) y nunca exponen el motivo: el motivo solo sale por
-- listar_bloqueos_conservacion_documentos, solo para ADMIN/RRHH.
--
-- Solicitudes de titular sobre sus documentos (ACCESO, RECTIFICACION,
-- SUPRESION), sin mensajes libres: el titular vinculado al empleado de
-- la empresa exacta las crea, lista las suyas y RRHH/ADMIN lista todas
-- las de la empresa y las atiende. Esta SQL no chequea la sesion web
-- verificada/2FA: el actor (app.usuario_id/app.empresa_id, empresa
-- exacta sin fallback via private._empresa_mcp_exacta()) lo aporta el
-- contexto del llamador.
--
-- Sin FK generica a las dos tablas de adjuntos: las funciones validan
-- la existencia del documento bloqueando su fila FOR UPDATE, y el
-- borrado serializa contra el bloqueo porque tambien bloquea el
-- documento. Solo rrhh_app ejecuta las funciones publicadas; el helper
-- de bloqueo no tiene EXECUTE para ningun rol de la API.
--
-- Codigos nuevos: DOC-CONSERVACION (preparar frenado),
-- DOC-CONSERVACION-YA-BLOQUEADO, DOC-CONSERVACION-YA-LEVANTADO,
-- DOC-CONSERVACION-MOTIVO-REQUERIDO, DOC-SOLICITUD-TIPO-INVALIDO,
-- DOC-SOLICITUD-DOCUMENTO-INVALIDO y DOC-SOLICITUD-YA-ATENDIDA, mas los
-- AUT-* y DOC-TIPO-INVALIDO existentes.

CREATE TABLE private.bloqueos_conservacion_documentos (
  id bigint GENERATED ALWAYS AS IDENTITY,
  empresa_id bigint NOT NULL,
  empleado_id bigint NOT NULL REFERENCES public.empleados (id) ON DELETE CASCADE,
  creado_por uuid NOT NULL,
  tipo_documento text NOT NULL,
  documento_id bigint NOT NULL,
  motivo text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  levantado_por uuid,
  levantado_en timestamptz,
  motivo_levantamiento text,
  CONSTRAINT bloqueos_conservacion_documentos_pk PRIMARY KEY (id),
  CONSTRAINT bloqueos_conservacion_documentos_creado_membresia_fk
    FOREIGN KEY (empresa_id, creado_por)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT bloqueos_conservacion_documentos_levantado_membresia_fk
    FOREIGN KEY (empresa_id, levantado_por)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT bloqueos_conservacion_documentos_tipo_valido CHECK (
    tipo_documento IN ('LEGAJO', 'CERTIFICADO')
  ),
  CONSTRAINT bloqueos_conservacion_documentos_motivo_valido CHECK (
    char_length(pg_catalog.btrim(motivo)) BETWEEN 1 AND 500
  ),
  CONSTRAINT bloqueos_conservacion_documentos_levantado_coherente CHECK (
    (levantado_por IS NULL AND levantado_en IS NULL AND motivo_levantamiento IS NULL)
    OR (levantado_por IS NOT NULL AND levantado_en IS NOT NULL
        AND motivo_levantamiento IS NOT NULL
        AND char_length(pg_catalog.btrim(motivo_levantamiento)) BETWEEN 1 AND 500
        AND levantado_en >= creado_en)
  )
);
-- A lo sumo un bloqueo activo por documento (sin FK a los adjuntos).
CREATE UNIQUE INDEX bloqueos_conservacion_activo_unico
  ON private.bloqueos_conservacion_documentos (tipo_documento, documento_id)
  WHERE levantado_en IS NULL;
CREATE INDEX bloqueos_conservacion_empresa_creado_idx
  ON private.bloqueos_conservacion_documentos (empresa_id, creado_en DESC);
CREATE INDEX bloqueos_conservacion_empresa_empleado_idx
  ON private.bloqueos_conservacion_documentos (empresa_id, empleado_id, creado_en DESC);
ALTER TABLE private.bloqueos_conservacion_documentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.bloqueos_conservacion_documentos
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TABLE private.solicitudes_titulares_documentos (
  id bigint GENERATED ALWAYS AS IDENTITY,
  empresa_id bigint NOT NULL,
  empleado_id bigint NOT NULL REFERENCES public.empleados (id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL,
  tipo text NOT NULL,
  documento_tipo text,
  documento_id bigint,
  estado text NOT NULL DEFAULT 'PENDIENTE',
  creada_en timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  atendida_por uuid,
  atendida_en timestamptz,
  CONSTRAINT solicitudes_titulares_documentos_pk PRIMARY KEY (id),
  CONSTRAINT solicitudes_titulares_documentos_titular_membresia_fk
    FOREIGN KEY (empresa_id, usuario_id)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT solicitudes_titulares_documentos_atendida_membresia_fk
    FOREIGN KEY (empresa_id, atendida_por)
    REFERENCES public.empresa_usuarios (empresa_id, usuario_id)
    ON DELETE CASCADE,
  CONSTRAINT solicitudes_titulares_documentos_tipo_valido CHECK (
    tipo IN ('ACCESO', 'RECTIFICACION', 'SUPRESION')
  ),
  CONSTRAINT solicitudes_titulares_documentos_documento_tipo_valido CHECK (
    documento_tipo IS NULL OR documento_tipo IN ('LEGAJO', 'CERTIFICADO')
  ),
  CONSTRAINT solicitudes_titulares_documentos_documento_coherente CHECK (
    (documento_tipo IS NULL) = (documento_id IS NULL)
  ),
  CONSTRAINT solicitudes_titulares_documentos_estado_valido CHECK (
    estado IN ('PENDIENTE', 'ATENDIDA')
  ),
  CONSTRAINT solicitudes_titulares_documentos_estado_coherente CHECK (
    (estado = 'PENDIENTE' AND atendida_por IS NULL AND atendida_en IS NULL)
    OR (estado = 'ATENDIDA' AND atendida_por IS NOT NULL AND atendida_en IS NOT NULL
        AND atendida_en >= creada_en)
  )
);
CREATE INDEX solicitudes_titulares_empresa_creada_idx
  ON private.solicitudes_titulares_documentos (empresa_id, creada_en DESC);
CREATE INDEX solicitudes_titulares_empresa_usuario_idx
  ON private.solicitudes_titulares_documentos (empresa_id, usuario_id, creada_en DESC);
ALTER TABLE private.solicitudes_titulares_documentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.solicitudes_titulares_documentos
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Bloqueo activo de un documento: solo lo consultan las funciones de
-- esta migracion (SECURITY DEFINER del dueno), sin EXECUTE de API.
CREATE OR REPLACE FUNCTION private._documento_conservacion_bloqueado(p_tipo text, p_documento bigint)
RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.bloqueos_conservacion_documentos AS b
    WHERE b.tipo_documento = p_tipo
      AND b.documento_id = p_documento
      AND b.levantado_en IS NULL
  )
$$;
REVOKE ALL ON FUNCTION private._documento_conservacion_bloqueado(text, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- Registrar un bloqueo: actor ADMIN/RRHH activo en la empresa exacta
-- pedida, con personal:escribir (LEGAJO) o disciplina:leer (CERTIFICADO)
-- antes de mirar el documento. El documento se bloquea FOR UPDATE y su
-- empresa duena debe ser la exacta; inexistente o de otra empresa es
-- AUT-FUERA-DE-ALCANCE. Se admite con el borrado ya pendiente: frena la
-- confirmacion (ver confirmar_borrado_documento).
CREATE OR REPLACE FUNCTION private.registrar_bloqueo_conservacion_documento(
  p_tipo text,
  p_documento bigint,
  p_motivo text
)
RETURNS TABLE (error text, id bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_actor record;
  v_empresa bigint;
  v_documento record;
  v_motivo text := NULLIF(pg_catalog.btrim(coalesce(p_motivo, '')), '');
  v_id bigint;
BEGIN
  error := NULL; id := NULL;
  IF p_tipo IS NULL OR p_tipo NOT IN ('LEGAJO', 'CERTIFICADO') THEN
    error := 'DOC-TIPO-INVALIDO'; RETURN NEXT; RETURN;
  END IF;
  SELECT * INTO v_actor FROM private.contexto_usuario() AS c WHERE c.id = v_usuario;
  IF NOT FOUND OR NOT v_actor.usuario_activo THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;
  v_empresa := private._empresa_mcp_exacta();
  IF v_empresa IS NULL THEN
    error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
  END IF;
  IF NOT v_actor.perfil_activo OR v_actor.perfil NOT IN ('ADMIN', 'RRHH') THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;
  IF p_tipo = 'LEGAJO' THEN
    IF NOT ('personal:escribir' = ANY(v_actor.permisos)) THEN
      error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
    END IF;
    SELECT d.id, d.empleado_id, e.empresa_id INTO v_documento
    FROM public.empleado_documentos AS d
    JOIN public.empleados AS e ON e.id = d.empleado_id
    WHERE d.id = p_documento
    FOR UPDATE OF d;
  ELSE
    IF NOT ('disciplina:leer' = ANY(v_actor.permisos)) THEN
      error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
    END IF;
    SELECT a.id, f.empleado_id, e.empresa_id INTO v_documento
    FROM public.falta_adjuntos AS a
    JOIN public.faltas AS f ON f.id = a.falta_id
    JOIN public.empleados AS e ON e.id = f.empleado_id
    WHERE a.id = p_documento
    FOR UPDATE OF a;
  END IF;
  IF NOT FOUND OR v_documento.empresa_id IS DISTINCT FROM v_empresa THEN
    error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
  END IF;
  IF private._documento_conservacion_bloqueado(p_tipo, p_documento) THEN
    error := 'DOC-CONSERVACION-YA-BLOQUEADO'; RETURN NEXT; RETURN;
  END IF;
  IF v_motivo IS NULL OR char_length(v_motivo) > 500 THEN
    error := 'DOC-CONSERVACION-MOTIVO-REQUERIDO'; RETURN NEXT; RETURN;
  END IF;
  BEGIN
    INSERT INTO private.bloqueos_conservacion_documentos
      (empresa_id, empleado_id, creado_por, tipo_documento, documento_id, motivo)
    VALUES
      (v_empresa, v_documento.empleado_id, v_actor.id, p_tipo, p_documento, v_motivo)
    RETURNING bloqueos_conservacion_documentos.id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    error := 'DOC-CONSERVACION-YA-BLOQUEADO'; RETURN NEXT; RETURN;
  END;
  id := v_id;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_bloqueo_conservacion_documento(text, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_bloqueo_conservacion_documento(text, bigint, text)
  TO rrhh_app;

-- Levantar un bloqueo activo: ADMIN/RRHH de la empresa exacta del
-- bloqueo, con el permiso del tipo, fila bloqueada FOR UPDATE y motivo
-- de levantamiento (1..500 tras trim). NULL en exito.
CREATE OR REPLACE FUNCTION private.levantar_bloqueo_conservacion_documento(
  p_bloqueo bigint,
  p_motivo text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_actor record;
  v_empresa bigint;
  v_bloqueo record;
  v_motivo text := NULLIF(pg_catalog.btrim(coalesce(p_motivo, '')), '');
BEGIN
  SELECT * INTO v_actor FROM private.contexto_usuario() AS c WHERE c.id = v_usuario;
  IF NOT FOUND OR NOT v_actor.usuario_activo THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  v_empresa := private._empresa_mcp_exacta();
  IF v_empresa IS NULL THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF NOT v_actor.perfil_activo OR v_actor.perfil NOT IN ('ADMIN', 'RRHH') THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT * INTO v_bloqueo
  FROM private.bloqueos_conservacion_documentos AS b
  WHERE b.id = p_bloqueo
  FOR UPDATE OF b;
  IF NOT FOUND OR v_bloqueo.empresa_id IS DISTINCT FROM v_empresa THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF v_bloqueo.tipo_documento = 'LEGAJO' THEN
    IF NOT ('personal:escribir' = ANY(v_actor.permisos)) THEN
      RETURN 'AUT-SIN-PERMISO';
    END IF;
  ELSIF NOT ('disciplina:leer' = ANY(v_actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF v_bloqueo.levantado_en IS NOT NULL THEN
    RETURN 'DOC-CONSERVACION-YA-LEVANTADO';
  END IF;
  IF v_motivo IS NULL OR char_length(v_motivo) > 500 THEN
    RETURN 'DOC-CONSERVACION-MOTIVO-REQUERIDO';
  END IF;
  UPDATE private.bloqueos_conservacion_documentos AS b
     SET levantado_por = v_actor.id,
         levantado_en = pg_catalog.statement_timestamp(),
         motivo_levantamiento = v_motivo
   WHERE b.id = v_bloqueo.id AND b.levantado_en IS NULL;
  IF NOT FOUND THEN
    RETURN 'DOC-CONSERVACION-YA-LEVANTADO';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.levantar_bloqueo_conservacion_documento(bigint, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.levantar_bloqueo_conservacion_documento(bigint, text)
  TO rrhh_app;

-- Listado para ADMIN/RRHH de la empresa exacta (otros actores, cero
-- filas): bloqueos activos y levantados de la empresa, con el nombre
-- del archivo si el documento aun existe. Orden: creado desc.
CREATE OR REPLACE FUNCTION private.listar_bloqueos_conservacion_documentos()
RETURNS TABLE (
  id bigint,
  tipo_documento text,
  documento_id bigint,
  empleado_id bigint,
  documento_nombre text,
  motivo text,
  creado_en timestamptz,
  levantado_en timestamptz,
  motivo_levantamiento text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    b.id,
    b.tipo_documento,
    b.documento_id,
    b.empleado_id,
    CASE b.tipo_documento
      WHEN 'LEGAJO' THEN d.nombre_archivo
      ELSE a.nombre_archivo
    END,
    b.motivo,
    b.creado_en,
    b.levantado_en,
    b.motivo_levantamiento
  FROM private.bloqueos_conservacion_documentos AS b
  LEFT JOIN public.empleado_documentos AS d
    ON d.id = b.documento_id AND b.tipo_documento = 'LEGAJO'
  LEFT JOIN public.falta_adjuntos AS a
    ON a.id = b.documento_id AND b.tipo_documento = 'CERTIFICADO'
  WHERE b.empresa_id = private._empresa_mcp_exacta()
    AND EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS c
      WHERE c.id = private.usuario_actual()
        AND c.perfil IN ('ADMIN', 'RRHH')
        AND c.usuario_activo AND c.perfil_activo
    )
  ORDER BY b.creado_en DESC, b.id DESC
$$;
REVOKE ALL ON FUNCTION private.listar_bloqueos_conservacion_documentos()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_bloqueos_conservacion_documentos()
  TO rrhh_app;

-- UC-79 recreado igual que 20261213023000, con una sola barrera nueva:
-- tras el lock del documento y el chequeo de borrado pendiente (el
-- reintento idempotente conserva su ruta) y antes de marcar el
-- pendiente o controlar la referencia EPP, un bloqueo de conservacion
-- activo devuelve DOC-CONSERVACION sin ruta ni marca.
CREATE OR REPLACE FUNCTION private.preparar_borrado_documento(p_tipo text, p_objetivo bigint, p_documento bigint, p_motivo text)
RETURNS TABLE (ruta text, error text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  falta record;
  documento record;
  v_motivo text := NULLIF(btrim(coalesce(p_motivo, '')), '');
BEGIN
  ruta := NULL; error := NULL;
  IF p_tipo IS NULL OR p_tipo NOT IN ('LEGAJO', 'CERTIFICADO') THEN
    error := 'DOC-TIPO-INVALIDO'; RETURN NEXT; RETURN;
  END IF;
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR actor.perfil NOT IN ('ADMIN', 'RRHH') THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;

  IF p_tipo = 'LEGAJO' THEN
    IF NOT ('personal:escribir' = ANY(actor.permisos))
       OR NOT private.autorizado_borrado_legajo(p_objetivo) THEN
      IF NOT ('personal:escribir' = ANY(actor.permisos)) THEN
        error := 'AUT-SIN-PERMISO';
      ELSE
        error := 'AUT-FUERA-DE-ALCANCE';
      END IF;
      RETURN NEXT; RETURN;
    END IF;
    SELECT * INTO documento FROM public.empleado_documentos
     WHERE id = p_documento AND empleado_id = p_objetivo FOR UPDATE;
    IF NOT FOUND THEN
      IF EXISTS (SELECT 1 FROM public.auditoria_eventos
        WHERE entidad = 'empleado_documentos' AND accion = 'CONFIRMAR_BORRADO'
          AND entidad_id = p_documento
          AND datos_nuevos->>'empresa_id' = private.empresa_activa_id()::text) THEN
        RETURN NEXT; RETURN;
      END IF;
      error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
    END IF;
    IF documento.borrado_pendiente_en IS NOT NULL THEN
      ruta := documento.storage_path; RETURN NEXT; RETURN;
    END IF;
    IF private._documento_conservacion_bloqueado(p_tipo, documento.id) THEN
      error := 'DOC-CONSERVACION'; RETURN NEXT; RETURN;
    END IF;
    IF v_motivo IS NULL OR char_length(v_motivo) > 500 THEN
      error := 'DOC-BORRADO-MOTIVO-REQUERIDO'; RETURN NEXT; RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM public.entregas WHERE constancia_documento_id = documento.id) THEN
      error := 'DOC-REFERENCIA-EPP'; RETURN NEXT; RETURN;
    END IF;
    UPDATE public.empleado_documentos
       SET borrado_pendiente_en = now(), borrado_pendiente_por = actor.id, motivo_borrado = v_motivo
     WHERE id = documento.id;
    INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_anteriores, datos_nuevos)
    VALUES (actor.id, 'PREPARAR_BORRADO', 'empleado_documentos', documento.id,
      pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
        'clasificacion', documento.clasificacion, 'borrado_pendiente', false),
      pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
        'clasificacion', documento.clasificacion, 'borrado_pendiente', true, 'motivo', v_motivo));
    ruta := documento.storage_path; RETURN NEXT; RETURN;
  END IF;

  IF NOT ('disciplina:leer' = ANY(actor.permisos)) OR NOT ('faltas:justificar' = ANY(actor.permisos)) THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;
  SELECT f.estado_justificacion INTO falta
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE f.id = p_objetivo AND e.empresa_id = private.empresa_activa_id()
  FOR SHARE OF f;
  IF NOT FOUND THEN error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN; END IF;
  SELECT * INTO documento FROM public.falta_adjuntos
   WHERE id = p_documento AND falta_id = p_objetivo FOR UPDATE;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM public.auditoria_eventos
      WHERE entidad = 'falta_adjuntos' AND accion = 'CONFIRMAR_BORRADO'
        AND entidad_id = p_documento
        AND datos_nuevos->>'empresa_id' = private.empresa_activa_id()::text) THEN
      RETURN NEXT; RETURN;
    END IF;
    error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
  END IF;
  IF documento.borrado_pendiente_en IS NOT NULL THEN
    ruta := documento.storage_path; RETURN NEXT; RETURN;
  END IF;
  IF private._documento_conservacion_bloqueado(p_tipo, documento.id) THEN
    error := 'DOC-CONSERVACION'; RETURN NEXT; RETURN;
  END IF;
  IF v_motivo IS NULL OR char_length(v_motivo) > 500 THEN
    error := 'DOC-BORRADO-MOTIVO-REQUERIDO'; RETURN NEXT; RETURN;
  END IF;
  UPDATE public.falta_adjuntos
     SET borrado_pendiente_en = now(), borrado_pendiente_por = actor.id, motivo_borrado = v_motivo
   WHERE id = documento.id;
  INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_anteriores, datos_nuevos)
  VALUES (actor.id, 'PREPARAR_BORRADO', 'falta_adjuntos', documento.id,
    pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
      'estado_justificacion', falta.estado_justificacion::text, 'borrado_pendiente', false),
    pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
      'estado_justificacion', falta.estado_justificacion::text, 'borrado_pendiente', true, 'motivo', v_motivo));
  ruta := documento.storage_path; RETURN NEXT; RETURN;
END;
$$;

-- UC-79 recreado igual que 20261213023000, con una sola barrera nueva:
-- con el documento ya pendiente, un bloqueo de conservacion activo al
-- confirmar devuelve false sin auditar ni borrar (queda pendiente).
CREATE OR REPLACE FUNCTION private.confirmar_borrado_documento(p_tipo text, p_objetivo bigint, p_documento bigint)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  falta record;
  documento record;
BEGIN
  IF p_tipo IS NULL OR p_tipo NOT IN ('LEGAJO', 'CERTIFICADO') THEN RETURN false; END IF;
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR actor.perfil NOT IN ('ADMIN', 'RRHH') THEN
    RETURN false;
  END IF;

  IF p_tipo = 'LEGAJO' THEN
    IF NOT ('personal:escribir' = ANY(actor.permisos))
       OR NOT private.autorizado_borrado_legajo(p_objetivo) THEN
      RETURN false;
    END IF;
    SELECT * INTO documento FROM public.empleado_documentos
     WHERE id = p_documento AND empleado_id = p_objetivo FOR UPDATE;
    IF NOT FOUND THEN
      RETURN EXISTS (SELECT 1 FROM public.auditoria_eventos
        WHERE entidad = 'empleado_documentos' AND accion = 'CONFIRMAR_BORRADO'
          AND entidad_id = p_documento
          AND datos_nuevos->>'empresa_id' = private.empresa_activa_id()::text);
    END IF;
    IF documento.borrado_pendiente_en IS NULL THEN RETURN false; END IF;
    IF private._documento_conservacion_bloqueado(p_tipo, documento.id) THEN
      RETURN false;
    END IF;
    IF EXISTS (SELECT 1 FROM public.entregas WHERE constancia_documento_id = documento.id) THEN
      RETURN false;
    END IF;
    INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_anteriores, datos_nuevos)
    VALUES (actor.id, 'CONFIRMAR_BORRADO', 'empleado_documentos', documento.id,
      pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
        'clasificacion', documento.clasificacion, 'borrado_pendiente', true, 'motivo', documento.motivo_borrado),
      pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
        'clasificacion', documento.clasificacion, 'borrado_pendiente', false, 'motivo', documento.motivo_borrado));
    DELETE FROM public.empleado_documentos WHERE id = documento.id;
    RETURN true;
  END IF;

  IF NOT ('disciplina:leer' = ANY(actor.permisos)) OR NOT ('faltas:justificar' = ANY(actor.permisos)) THEN
    RETURN false;
  END IF;
  SELECT f.estado_justificacion INTO falta
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE f.id = p_objetivo AND e.empresa_id = private.empresa_activa_id()
  FOR SHARE OF f;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT * INTO documento FROM public.falta_adjuntos
   WHERE id = p_documento AND falta_id = p_objetivo FOR UPDATE;
  IF NOT FOUND THEN
    RETURN EXISTS (SELECT 1 FROM public.auditoria_eventos
      WHERE entidad = 'falta_adjuntos' AND accion = 'CONFIRMAR_BORRADO'
        AND entidad_id = p_documento
        AND datos_nuevos->>'empresa_id' = private.empresa_activa_id()::text);
  END IF;
  IF documento.borrado_pendiente_en IS NULL THEN RETURN false; END IF;
  IF private._documento_conservacion_bloqueado(p_tipo, documento.id) THEN
    RETURN false;
  END IF;
  INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_anteriores, datos_nuevos)
  VALUES (actor.id, 'CONFIRMAR_BORRADO', 'falta_adjuntos', documento.id,
    pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
      'estado_justificacion', falta.estado_justificacion::text, 'borrado_pendiente', true, 'motivo', documento.motivo_borrado),
    pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(),
      'estado_justificacion', falta.estado_justificacion::text, 'borrado_pendiente', false, 'motivo', documento.motivo_borrado));
  DELETE FROM public.falta_adjuntos WHERE id = documento.id;
  RETURN true;
END;
$$;

-- Listados recreados igual que 20261213023000 mas, por archivo,
-- bloqueadoConservacion=true solo con bloqueo activo (sin clave en
-- false, igual que borradoPendiente; jamas el motivo).
CREATE OR REPLACE FUNCTION private.listar_documentos_legajo(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN private.puede_consultar_documentos_legajo(objetivo) THEN COALESCE((
    SELECT jsonb_agg((jsonb_build_object('id', id::text, 'nombre', nombre_archivo, 'clasificacion', clasificacion)
             || CASE WHEN borrado_pendiente_en IS NOT NULL
                     THEN pg_catalog.jsonb_build_object('borradoPendiente', true)
                     ELSE '{}'::jsonb END
             || CASE WHEN EXISTS (
                      SELECT 1 FROM private.bloqueos_conservacion_documentos AS b
                      WHERE b.tipo_documento = 'LEGAJO'
                        AND b.documento_id = empleado_documentos.id
                        AND b.levantado_en IS NULL)
                     THEN pg_catalog.jsonb_build_object('bloqueadoConservacion', true)
                     ELSE '{}'::jsonb END) ORDER BY id DESC)
    FROM public.empleado_documentos
    WHERE empleado_id = objetivo
      AND ((borrado_pendiente_en IS NOT NULL AND private.autorizado_documentos_legajo(objetivo))
        OR (borrado_pendiente_en IS NULL
            AND (private.autorizado_documentos_legajo(objetivo) OR clasificacion = 'NO_SENSIBLE')))
  ), '[]'::jsonb) END
$$;

CREATE OR REPLACE FUNCTION private.certificados_de_falta(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object('estado', f.estado_justificacion, 'archivos', COALESCE((
    SELECT jsonb_agg((jsonb_build_object('id', a.id::text, 'nombre', a.nombre_archivo)
             || CASE WHEN a.borrado_pendiente_en IS NOT NULL
                     THEN pg_catalog.jsonb_build_object('borradoPendiente', true)
                     ELSE '{}'::jsonb END
             || CASE WHEN EXISTS (
                      SELECT 1 FROM private.bloqueos_conservacion_documentos AS b
                      WHERE b.tipo_documento = 'CERTIFICADO'
                        AND b.documento_id = a.id
                        AND b.levantado_en IS NULL)
                     THEN pg_catalog.jsonb_build_object('bloqueadoConservacion', true)
                     ELSE '{}'::jsonb END) ORDER BY a.id)
    FROM public.falta_adjuntos a WHERE a.falta_id = f.id
      AND (a.borrado_pendiente_en IS NULL OR private.puede_leer_certificados_falta(f.id))
  ), '[]'::jsonb))
  FROM public.faltas f WHERE f.id = objetivo AND private.puede_leer_certificados_falta(objetivo)
$$;

REVOKE ALL ON FUNCTION private.preparar_borrado_documento(text, bigint, bigint, text),
  private.confirmar_borrado_documento(text, bigint, bigint),
  private.listar_documentos_legajo(bigint),
  private.certificados_de_falta(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.preparar_borrado_documento(text, bigint, bigint, text),
  private.confirmar_borrado_documento(text, bigint, bigint),
  private.listar_documentos_legajo(bigint),
  private.certificados_de_falta(bigint)
  TO rrhh_app;

-- Crear una solicitud del titular: el actor debe ser el usuario
-- vinculado (empleados.usuario_id) al empleado de la empresa exacta;
-- el documento, si viene, debe ser de ese mismo empleado (fila
-- bloqueada FOR UPDATE). Sin texto libre: solo tipo y documento.
CREATE OR REPLACE FUNCTION private.crear_solicitud_titular_documento(
  p_tipo text,
  p_documento_tipo text,
  p_documento bigint
)
RETURNS TABLE (error text, id bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_actor record;
  v_empresa bigint;
  v_empleado record;
  v_documento record;
  v_id bigint;
BEGIN
  error := NULL; id := NULL;
  IF p_tipo IS NULL OR p_tipo NOT IN ('ACCESO', 'RECTIFICACION', 'SUPRESION') THEN
    error := 'DOC-SOLICITUD-TIPO-INVALIDO'; RETURN NEXT; RETURN;
  END IF;
  IF (p_documento_tipo IS NULL) <> (p_documento IS NULL) THEN
    error := 'DOC-SOLICITUD-DOCUMENTO-INVALIDO'; RETURN NEXT; RETURN;
  END IF;
  IF p_documento_tipo IS NOT NULL AND p_documento_tipo NOT IN ('LEGAJO', 'CERTIFICADO') THEN
    error := 'DOC-TIPO-INVALIDO'; RETURN NEXT; RETURN;
  END IF;
  SELECT * INTO v_actor FROM private.contexto_usuario() AS c WHERE c.id = v_usuario;
  IF NOT FOUND OR NOT v_actor.usuario_activo THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;
  v_empresa := private._empresa_mcp_exacta();
  IF v_empresa IS NULL THEN
    error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
  END IF;
  IF NOT v_actor.perfil_activo THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;
  SELECT * INTO v_empleado
  FROM public.empleados AS e
  WHERE e.usuario_id = v_actor.id AND e.empresa_id = v_empresa
  FOR SHARE OF e;
  IF NOT FOUND THEN
    error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
  END IF;
  IF p_documento IS NOT NULL THEN
    IF p_documento_tipo = 'LEGAJO' THEN
      SELECT d.id INTO v_documento
      FROM public.empleado_documentos AS d
      WHERE d.id = p_documento AND d.empleado_id = v_empleado.id
      FOR UPDATE OF d;
    ELSE
      SELECT a.id INTO v_documento
      FROM public.falta_adjuntos AS a
      JOIN public.faltas AS f ON f.id = a.falta_id
      WHERE a.id = p_documento AND f.empleado_id = v_empleado.id
      FOR UPDATE OF a;
    END IF;
    IF NOT FOUND THEN
      error := 'AUT-FUERA-DE-ALCANCE'; RETURN NEXT; RETURN;
    END IF;
  END IF;
  INSERT INTO private.solicitudes_titulares_documentos
    (empresa_id, empleado_id, usuario_id, tipo, documento_tipo, documento_id, estado)
  VALUES
    (v_empresa, v_empleado.id, v_actor.id, p_tipo, p_documento_tipo, p_documento, 'PENDIENTE')
  RETURNING solicitudes_titulares_documentos.id INTO v_id;
  id := v_id;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION private.crear_solicitud_titular_documento(text, text, bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.crear_solicitud_titular_documento(text, text, bigint)
  TO rrhh_app;

-- Listado segun el actor, en una sola funcion: ADMIN/RRHH activo ve
-- todas las de la empresa exacta; el titular vinculado ve solo las
-- suyas; cualquier otro actor (o sin empresa exacta), cero filas. El
-- nombre del solicitante es nombres + apellido del usuario titular,
-- nunca su email. Orden: creada desc.
CREATE OR REPLACE FUNCTION private.listar_solicitudes_titulares_mcp()
RETURNS TABLE (
  id bigint,
  empleado_id bigint,
  tipo text,
  documento_tipo text,
  documento_id bigint,
  estado text,
  creada_en timestamptz,
  atendida_en timestamptz,
  solicitante text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_actor record;
  v_empresa bigint;
  v_empleado bigint;
  v_es_admin_rrhh boolean;
BEGIN
  SELECT * INTO v_actor FROM private.contexto_usuario() AS c WHERE c.id = v_usuario;
  IF NOT FOUND OR NOT v_actor.usuario_activo OR NOT v_actor.perfil_activo THEN
    RETURN;
  END IF;
  v_empresa := private._empresa_mcp_exacta();
  IF v_empresa IS NULL THEN
    RETURN;
  END IF;
  v_es_admin_rrhh := v_actor.perfil IN ('ADMIN', 'RRHH');
  IF NOT v_es_admin_rrhh THEN
    SELECT e.id INTO v_empleado
    FROM public.empleados AS e
    WHERE e.usuario_id = v_actor.id AND e.empresa_id = v_empresa;
    IF NOT FOUND THEN
      RETURN;
    END IF;
  END IF;
  RETURN QUERY
  SELECT
    s.id,
    s.empleado_id,
    s.tipo,
    s.documento_tipo,
    s.documento_id,
    s.estado,
    s.creada_en,
    s.atendida_en,
    pg_catalog.btrim(u.nombres || ' ' || u.apellido)
  FROM private.solicitudes_titulares_documentos AS s
  JOIN public.usuarios AS u ON u.id = s.usuario_id
  WHERE s.empresa_id = v_empresa
    AND (v_es_admin_rrhh
         OR (s.usuario_id = v_actor.id AND s.empleado_id = v_empleado))
  ORDER BY s.creada_en DESC, s.id DESC;
  RETURN;
END;
$$;
REVOKE ALL ON FUNCTION private.listar_solicitudes_titulares_mcp()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_solicitudes_titulares_mcp()
  TO rrhh_app;

-- Atender una solicitud PENDIENTE: solo ADMIN/RRHH de la empresa
-- exacta de la solicitud, fila bloqueada FOR UPDATE. NULL en exito.
CREATE OR REPLACE FUNCTION private.atender_solicitud_titular_documento(p_solicitud bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := private.usuario_actual();
  v_actor record;
  v_empresa bigint;
  v_solicitud record;
BEGIN
  SELECT * INTO v_actor FROM private.contexto_usuario() AS c WHERE c.id = v_usuario;
  IF NOT FOUND OR NOT v_actor.usuario_activo THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  v_empresa := private._empresa_mcp_exacta();
  IF v_empresa IS NULL THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF NOT v_actor.perfil_activo OR v_actor.perfil NOT IN ('ADMIN', 'RRHH') THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT * INTO v_solicitud
  FROM private.solicitudes_titulares_documentos AS s
  WHERE s.id = p_solicitud
  FOR UPDATE OF s;
  IF NOT FOUND OR v_solicitud.empresa_id IS DISTINCT FROM v_empresa THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF v_solicitud.estado <> 'PENDIENTE' THEN
    RETURN 'DOC-SOLICITUD-YA-ATENDIDA';
  END IF;
  UPDATE private.solicitudes_titulares_documentos AS s
     SET estado = 'ATENDIDA',
         atendida_por = v_actor.id,
         atendida_en = pg_catalog.statement_timestamp()
   WHERE s.id = v_solicitud.id AND s.estado = 'PENDIENTE';
  IF NOT FOUND THEN
    RETURN 'DOC-SOLICITUD-YA-ATENDIDA';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.atender_solicitud_titular_documento(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.atender_solicitud_titular_documento(bigint)
  TO rrhh_app;
