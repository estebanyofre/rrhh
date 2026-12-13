-- TK-72: borrado manual en dos fases (ADMIN/RRHH, empresa activa) de
-- documentos del legajo y certificados de faltas. Preparar registra el
-- estado previo (auditoria sin PII ni datos del archivo), guarda el motivo
-- y oculta el archivo de listados y descargas; el servidor borra la ruta
-- devuelta de Storage y recien entonces confirmar audita y elimina la fila.
-- UC-79 / RN-DOC-01. El motivo solo se persiste en las columnas del
-- pendiente y en las auditorias propias del borrado; los errores devuelven
-- solo codigos, sin ruta ni motivo. Los listados conservan la forma previa
-- de cada archivo y solo agregan borradoPendiente=true a los pendientes.
-- No hay vencimiento automatico ni politica de conservacion vigente en la
-- base (ADR 0024): la unica barrera previa es la referencia EPP existente.
ALTER TABLE public.empleado_documentos
  ADD COLUMN borrado_pendiente_en timestamp with time zone,
  ADD COLUMN borrado_pendiente_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN motivo_borrado text,
  ADD CONSTRAINT empleado_documentos_borrado_pendiente_valido
    CHECK ((borrado_pendiente_en IS NULL) = (motivo_borrado IS NULL)
      AND (motivo_borrado IS NULL OR btrim(motivo_borrado) <> ''));

ALTER TABLE public.falta_adjuntos
  ADD COLUMN borrado_pendiente_en timestamp with time zone,
  ADD COLUMN borrado_pendiente_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN motivo_borrado text,
  ADD CONSTRAINT falta_adjuntos_borrado_pendiente_valido
    CHECK ((borrado_pendiente_en IS NULL) = (motivo_borrado IS NULL)
      AND (motivo_borrado IS NULL OR btrim(motivo_borrado) <> ''));

-- Autorizacion del borrado: perfil ADMIN/RRHH activo en la empresa activa,
-- permiso de escritura del modulo y alcance sobre el objetivo, igual que
-- clasificar (legajo) o leer/al adjuntar certificados (falta).
CREATE FUNCTION private.autorizado_borrado_legajo(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.empleados e
    CROSS JOIN private.contexto_usuario() actor
    WHERE e.id = objetivo
      AND e.empresa_id = private.empresa_activa_id()
      AND actor.usuario_activo AND actor.perfil_activo
      AND actor.perfil IN ('ADMIN', 'RRHH')
      AND 'personal:escribir' = ANY(actor.permisos)
      AND private.puede_leer_empleado(e.id, e.usuario_id)
  )
$$;

CREATE FUNCTION private.autorizado_borrado_certificado(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.faltas f
    JOIN public.empleados e ON e.id = f.empleado_id
    CROSS JOIN private.contexto_usuario() actor
    WHERE f.id = objetivo
      AND e.empresa_id = private.empresa_activa_id()
      AND actor.usuario_activo AND actor.perfil_activo
      AND actor.perfil IN ('ADMIN', 'RRHH')
      AND 'disciplina:leer' = ANY(actor.permisos)
      AND 'faltas:justificar' = ANY(actor.permisos)
  )
$$;

-- Fase 1: marca el pendiente, audita el estado previo y devuelve la ruta.
-- Idempotente: un reintento con el documento ya pendiente devuelve la misma
-- ruta sin tocar el motivo ni auditar de nuevo. Errores sin filtrar datos:
-- DOC-TIPO-INVALIDO, AUT-SIN-PERMISO, AUT-FUERA-DE-ALCANCE,
-- DOC-BORRADO-MOTIVO-REQUERIDO y DOC-REFERENCIA-EPP (solo LEGAJO: el
-- documento ya es constancia de una entrega). El par (ruta NULL, error
-- NULL) se devuelve unicamente cuando la fila ya no existe porque su
-- confirmacion ya quedo auditada en la empresa activa (borrado ya
-- confirmado, para que el caso de uso no reintente el borrado en Storage);
-- nunca en un error de autorizacion, alcance, motivo o referencia.
CREATE FUNCTION private.preparar_borrado_documento(p_tipo text, p_objetivo bigint, p_documento bigint, p_motivo text)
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
      -- Sin el permiso de escritura es un problema de permiso; el resto ya
      -- paso el control de perfil/activo y cae en alcance/empresa.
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
      -- (NULL, NULL) solo si la confirmacion ya quedo auditada; si nunca
      -- existio en este alcance, es un error como cualquier otro.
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
    -- (NULL, NULL) solo si la confirmacion ya quedo auditada (ver LEGAJO).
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

-- Fase 2: solo tras borrar el archivo de Storage el servidor confirma.
-- Audita (sin datos del archivo), conserva el estado de la falta y elimina
-- la fila. Idempotente: si la fila ya no existe pero la confirmacion ya fue
-- auditada en la empresa activa, devuelve true sin auditar de nuevo. La
-- autorizacion se verifica antes que la idempotencia.
CREATE FUNCTION private.confirmar_borrado_documento(p_tipo text, p_objetivo bigint, p_documento bigint)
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
    -- Segunda barrera: preparar ya bloqueo las referencias y
    -- registrar_entrega no acepta constancias pendientes.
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

-- Listados: el pendiente solo lo ven ADMIN/RRHH autorizados (con
-- borradoPendiente para reintentar), nunca el titular ni otros perfiles.
CREATE OR REPLACE FUNCTION private.listar_documentos_legajo(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN private.puede_consultar_documentos_legajo(objetivo) THEN COALESCE((
    SELECT jsonb_agg((jsonb_build_object('id', id::text, 'nombre', nombre_archivo, 'clasificacion', clasificacion)
             || CASE WHEN borrado_pendiente_en IS NOT NULL
                     THEN pg_catalog.jsonb_build_object('borradoPendiente', true)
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
                     ELSE '{}'::jsonb END) ORDER BY a.id)
    FROM public.falta_adjuntos a WHERE a.falta_id = f.id
      AND (a.borrado_pendiente_en IS NULL OR private.puede_leer_certificados_falta(f.id))
  ), '[]'::jsonb))
  FROM public.faltas f WHERE f.id = objetivo AND private.puede_leer_certificados_falta(objetivo)
$$;

-- Descargas: un pendiente no se entrega a nadie, tampoco a quien lo borra.
CREATE OR REPLACE FUNCTION private.documento_legajo_para_descarga(objetivo bigint, documento bigint, descargar boolean)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  WITH autorizado AS (
    SELECT d.id, d.storage_path, d.nombre_archivo
    FROM public.empleado_documentos d
    WHERE d.empleado_id = objetivo AND d.id = documento
      AND d.borrado_pendiente_en IS NULL
      AND private.puede_consultar_documentos_legajo(objetivo)
      AND (private.autorizado_documentos_legajo(objetivo) OR d.clasificacion = 'NO_SENSIBLE')
  ), registrado AS (
    INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_nuevos)
    SELECT NULLIF(pg_catalog.current_setting('app.usuario_id', true), '')::uuid,
      'SOLICITAR_ACCESO', 'empleado_documentos', id,
      pg_catalog.jsonb_build_object(
        'empresa_id', private.empresa_activa_id(),
        'modo', CASE descargar WHEN true THEN 'DESCARGA' WHEN false THEN 'VISTA_PREVIA' ELSE 'SIN_ESPECIFICAR' END
      )
    FROM autorizado
    RETURNING entidad_id
  )
  SELECT a.storage_path, a.nombre_archivo
  FROM autorizado a JOIN registrado r ON r.entidad_id = a.id
$$;

CREATE OR REPLACE FUNCTION private.certificado_falta_para_enlace(objetivo bigint, adjunto bigint, descargar boolean)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  WITH autorizado AS (
    SELECT a.id, a.storage_path, a.nombre_archivo
    FROM public.falta_adjuntos a
    WHERE a.falta_id = objetivo AND a.id = adjunto
      AND a.borrado_pendiente_en IS NULL
      AND private.puede_leer_certificados_falta(objetivo)
  ), registrado AS (
    INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_nuevos)
    SELECT pg_catalog.current_setting('app.usuario_id')::uuid, 'SOLICITAR_ACCESO', 'falta_adjuntos', id,
      pg_catalog.jsonb_build_object(
        'empresa_id', private.empresa_activa_id(),
        'modo', CASE descargar WHEN true THEN 'DESCARGA' WHEN false THEN 'VISTA_PREVIA' ELSE 'SIN_ESPECIFICAR' END
      )
    FROM autorizado
    RETURNING entidad_id
  )
  SELECT a.storage_path, a.nombre_archivo
  FROM autorizado a JOIN registrado r ON r.entidad_id = a.id
$$;

-- EPP: sin referencias nuevas sobre un documento con borrado pendiente. El
-- FOR SHARE de la constancia serializa contra el FOR UPDATE de preparar, y
-- el resto de la entrega queda igual.
CREATE OR REPLACE FUNCTION private.registrar_entrega(
  objetivo bigint, p_fecha date, p_clave text, p_observacion text,
  p_constancia bigint, p_lineas jsonb
)
RETURNS TABLE(error text, entrega_id bigint)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  linea jsonb;
  articulo record;
  deposito record;
  equipo record;
  existente bigint;
  cabecera bigint;
  linea_id bigint;
  error_linea text;
  anterior date;
  resultante date;
  saldo integer;
  constancia_pendiente timestamp with time zone;
BEGIN
  error := NULL; entrega_id := NULL;
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:operar' = ANY(actor.permisos)) THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;

  SELECT * INTO empleado FROM public.empleados WHERE id = objetivo;
  IF NOT FOUND THEN error := 'EMP-NO-ENCONTRADO'; RETURN NEXT; RETURN; END IF;
  IF p_fecha < empleado.fecha_ingreso THEN error := 'EQU-ENTREGA-PRE-INGRESO'; RETURN NEXT; RETURN; END IF;
  IF empleado.fecha_egreso IS NOT NULL AND p_fecha > empleado.fecha_egreso THEN
    error := 'EQU-ENTREGA-POST-EGRESO'; RETURN NEXT; RETURN;
  END IF;
  IF p_constancia IS NOT NULL THEN
    SELECT d.borrado_pendiente_en INTO constancia_pendiente
    FROM public.empleado_documentos d
    WHERE d.id = p_constancia AND d.empleado_id = objetivo FOR SHARE;
    IF NOT FOUND OR constancia_pendiente IS NOT NULL THEN
      error := 'EQU-CONSTANCIA-INVALIDA'; RETURN NEXT; RETURN;
    END IF;
  END IF;

  -- RN-EQU-02: reintentar la confirmación devuelve la entrega ya creada.
  SELECT id INTO existente FROM public.entregas
    WHERE empleado_id = objetivo AND clave_idempotencia = btrim(p_clave);
  IF FOUND THEN entrega_id := existente; RETURN NEXT; RETURN; END IF;

  INSERT INTO public.entregas (empleado_id, fecha, observacion, clave_idempotencia, constancia_documento_id)
    VALUES (objetivo, p_fecha, NULLIF(btrim(coalesce(p_observacion, '')), ''), btrim(p_clave), p_constancia)
    RETURNING id INTO cabecera;

  FOR linea IN
    SELECT e.elem FROM jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb)) WITH ORDINALITY AS e(elem, ord)
    ORDER BY nullif(e.elem->>'depositoId', '')::bigint, nullif(e.elem->>'articuloId', '')::bigint,
      nullif(e.elem->>'varianteId', '')::bigint NULLS FIRST, nullif(e.elem->>'equipoId', '')::bigint NULLS FIRST
  LOOP
    SELECT * INTO articulo FROM public.articulos WHERE id = nullif(linea->>'articuloId', '')::bigint;
    IF NOT FOUND OR NOT articulo.activo THEN error := 'EQU-ARTICULO-INEXISTENTE'; RETURN NEXT; RETURN; END IF;
    SELECT * INTO deposito FROM public.depositos WHERE id = nullif(linea->>'depositoId', '')::bigint;
    IF NOT FOUND OR NOT deposito.activo THEN error := 'EQU-DEPOSITO-INEXISTENTE'; RETURN NEXT; RETURN; END IF;
    IF coalesce((linea->>'cantidad')::integer, 0) <= 0 THEN
      error := 'EQU-CANTIDAD-INVALIDA'; RETURN NEXT; RETURN;
    END IF;
    IF linea->>'tipo' = 'REEMPLAZO_ANTICIPADO' AND btrim(coalesce(linea->>'motivo', '')) = '' THEN
      error := 'EQU-REEMPLAZO-SIN-MOTIVO'; RETURN NEXT; RETURN;
    END IF;
    IF nullif(linea->>'varianteId', '') IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.articulo_variantes v
      WHERE v.id = nullif(linea->>'varianteId', '')::bigint AND v.articulo_id = articulo.id AND v.activo
    ) THEN error := 'EQU-VARIANTE-INVALIDA'; RETURN NEXT; RETURN; END IF;
    IF articulo.seguimiento = 'UNIDAD' THEN
      IF coalesce((linea->>'cantidad')::integer, 0) <> 1 OR nullif(linea->>'equipoId', '') IS NULL THEN
        error := 'EQU-EQUIPO-INVALIDO'; RETURN NEXT; RETURN;
      END IF;
      SELECT * INTO equipo FROM public.equipos
        WHERE id = nullif(linea->>'equipoId', '')::bigint FOR UPDATE;
      IF NOT FOUND OR equipo.articulo_id <> articulo.id OR equipo.estado <> 'DISPONIBLE' OR NOT equipo.activo THEN
        error := 'EQU-EQUIPO-NO-DISPONIBLE'; RETURN NEXT; RETURN;
      END IF;
      IF equipo.deposito_id <> deposito.id THEN
        error := 'EQU-EQUIPO-EN-OTRO-DEPOSITO'; RETURN NEXT; RETURN;
      END IF;
    ELSE
      IF nullif(linea->>'equipoId', '') IS NOT NULL THEN
        error := 'EQU-EQUIPO-INVALIDO'; RETURN NEXT; RETURN;
      END IF;
      PERFORM private.bloquear_saldo(deposito.id, articulo.id, nullif(linea->>'varianteId', '')::bigint);
      SELECT cantidad INTO saldo FROM public.existencias
        WHERE deposito_id = deposito.id AND articulo_id = articulo.id
          AND variante_id IS NOT DISTINCT FROM nullif(linea->>'varianteId', '')::bigint FOR UPDATE;
      IF saldo < (linea->>'cantidad')::integer THEN
        error := 'EQU-STOCK-INSUFICIENTE'; RETURN NEXT; RETURN;
      END IF;
    END IF;

    SELECT l.proxima_renovacion_resultante INTO anterior
      FROM public.entrega_lineas l JOIN public.entregas en ON en.id = l.entrega_id
      WHERE en.empleado_id = objetivo AND l.articulo_id = articulo.id
        AND l.proxima_renovacion_resultante IS NOT NULL
      ORDER BY en.fecha DESC, l.id DESC LIMIT 1;

    resultante := CASE
      WHEN articulo.renovacion_meses IS NULL THEN NULL
      WHEN linea->>'tipo' = 'REEMPLAZO_ANTICIPADO'
        AND NOT coalesce((linea->>'reiniciaPlazo')::boolean, false) AND anterior IS NOT NULL THEN anterior
      ELSE private.sumar_meses_equipos(p_fecha, articulo.renovacion_meses)
    END;

    INSERT INTO public.entrega_lineas (
      entrega_id, articulo_id, variante_id, deposito_id, equipo_id, cantidad, tipo, motivo,
      reinicia_plazo, articulo_nombre, unidad_medida, seguimiento, requiere_devolucion,
      renovacion_meses, proxima_renovacion_anterior, proxima_renovacion_resultante)
    VALUES (cabecera, articulo.id, nullif(linea->>'varianteId', '')::bigint, deposito.id,
      nullif(linea->>'equipoId', '')::bigint, (linea->>'cantidad')::integer,
      coalesce(nullif(linea->>'tipo', ''), 'INICIAL')::public.entrega_tipo,
      NULLIF(btrim(coalesce(linea->>'motivo', '')), ''),
      coalesce((linea->>'reiniciaPlazo')::boolean, false),
      articulo.nombre, articulo.unidad_medida, articulo.seguimiento, articulo.requiere_devolucion,
      articulo.renovacion_meses, anterior, resultante)
    RETURNING id INTO linea_id;

    IF articulo.seguimiento = 'CANTIDAD' THEN
      error_linea := private.aplicar_saldo(deposito.id, articulo.id,
        nullif(linea->>'varianteId', '')::bigint, -(linea->>'cantidad')::integer,
        'ENTREGA', p_fecha, null, null, linea_id, null);
      IF error_linea IS NOT NULL THEN error := error_linea; RETURN NEXT; RETURN; END IF;
    ELSE
      UPDATE public.equipos SET estado = 'ASIGNADO' WHERE id = equipo.id;
    END IF;
  END LOOP;

  entrega_id := cabecera;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION private.autorizado_borrado_legajo(bigint),
  private.autorizado_borrado_certificado(bigint),
  private.preparar_borrado_documento(text, bigint, bigint, text),
  private.confirmar_borrado_documento(text, bigint, bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.preparar_borrado_documento(text, bigint, bigint, text),
  private.confirmar_borrado_documento(text, bigint, bigint) TO rrhh_app;
