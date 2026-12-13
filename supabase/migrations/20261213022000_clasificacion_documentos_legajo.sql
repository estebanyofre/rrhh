-- TK-72: todo documento del legajo es sensible hasta clasificarlo.
-- Nace PENDIENTE (los documentos historicos quedan PENDIENTE por el DEFAULT)
-- y solo ADMIN/RRHH en la empresa activa, con alcance sobre el legajo, lo
-- ve, lo descarga o lo clasifica. El titular solo ve/descarga NO_SENSIBLE.
ALTER TABLE public.empleado_documentos
  ADD COLUMN clasificacion text NOT NULL DEFAULT 'PENDIENTE',
  ADD CONSTRAINT empleado_documentos_clasificacion_valida
    CHECK (clasificacion IN ('PENDIENTE', 'SENSIBLE', 'NO_SENSIBLE'));

CREATE OR REPLACE FUNCTION private.autorizado_documentos_legajo(objetivo bigint)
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
      AND 'personal:leer' = ANY(actor.permisos)
      AND private.puede_leer_empleado(e.id, e.usuario_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.puede_consultar_documentos_legajo(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.empleados e CROSS JOIN private.contexto_usuario() actor
    WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
      AND actor.usuario_activo AND actor.perfil_activo
      AND 'personal:leer' = ANY(actor.permisos)
      AND (
        e.usuario_id = NULLIF(pg_catalog.current_setting('app.usuario_id', true), '')::uuid
        OR ('personal:escribir' = ANY(actor.permisos) AND private.puede_leer_empleado(e.id, e.usuario_id))
      )
  )
$$;

-- Clasificar (SENSIBLE si sensible=true, NO_SENSIBLE si false). Devuelve
-- false solo si no autoriza o el documento no es de ese legajo/empresa.
-- Autorizado y ya en el destino: true sin tocar la fila ni auditar.
-- La auditoria guarda solo empresa y clasificaciones, nunca el contenido.
CREATE OR REPLACE FUNCTION private.clasificar_documento_legajo(objetivo bigint, documento bigint, sensible boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  actual text;
  destino text;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR actor.perfil NOT IN ('ADMIN', 'RRHH')
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN false;
  END IF;
  IF sensible IS NULL THEN RETURN false; END IF;
  SELECT * INTO empleado FROM public.empleados
   WHERE id = objetivo AND empresa_id = private.empresa_activa_id();
  IF NOT FOUND OR NOT private.puede_leer_empleado(empleado.id, empleado.usuario_id) THEN
    RETURN false;
  END IF;
  SELECT clasificacion INTO actual FROM public.empleado_documentos
   WHERE id = documento AND empleado_id = objetivo FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  destino := CASE WHEN sensible THEN 'SENSIBLE' ELSE 'NO_SENSIBLE' END;
  IF actual = destino THEN RETURN true; END IF;
  UPDATE public.empleado_documentos SET clasificacion = destino WHERE id = documento;
  INSERT INTO public.auditoria_eventos (usuario_id, accion, entidad, entidad_id, datos_anteriores, datos_nuevos)
  VALUES (actor.id, 'CAMBIAR_CLASIFICACION', 'empleado_documentos', documento,
    pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(), 'clasificacion', actual),
    pg_catalog.jsonb_build_object('empresa_id', private.empresa_activa_id(), 'clasificacion', destino));
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION private.listar_documentos_legajo(objetivo bigint)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN private.puede_consultar_documentos_legajo(objetivo) THEN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', id::text, 'nombre', nombre_archivo, 'clasificacion', clasificacion) ORDER BY id DESC)
    FROM public.empleado_documentos
    WHERE empleado_id = objetivo
      AND (private.autorizado_documentos_legajo(objetivo) OR clasificacion = 'NO_SENSIBLE')
  ), '[]'::jsonb) END
$$;

-- Misma autorizacion que el listado, por documento. Cada solicitud
-- autorizada audita SOLICITAR_ACCESO antes de devolver la ruta al servidor
-- para firmarla (sin nombre, ruta ni contenido), como en certificados.
CREATE OR REPLACE FUNCTION private.documento_legajo_para_descarga(objetivo bigint, documento bigint, descargar boolean)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  WITH autorizado AS (
    SELECT d.id, d.storage_path, d.nombre_archivo
    FROM public.empleado_documentos d
    WHERE d.empleado_id = objetivo AND d.id = documento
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

-- Compatibilidad con el servidor anterior: su unico uso es descargar.
CREATE OR REPLACE FUNCTION private.documento_legajo_para_descarga(objetivo bigint, documento bigint)
RETURNS TABLE (ruta text, nombre text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT * FROM private.documento_legajo_para_descarga(objetivo, documento, true)
$$;

-- Todo documento nuevo nace PENDIENTE, sin excepcion.
CREATE OR REPLACE FUNCTION private.guardar_documento_legajo(objetivo bigint, ruta text, nombre text, mime text, bytes integer)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  error_acceso text := private.validar_adjuntar_documento_legajo(objetivo);
BEGIN
  IF error_acceso IS NOT NULL THEN RETURN error_acceso; END IF;
  IF ruta IS NULL OR ruta !~ ('^' || objetivo::text || '/[a-f0-9-]{36}$')
     OR NULLIF(btrim(nombre), '') IS NULL OR mime IS NULL
     OR mime NOT IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
     OR bytes IS NULL OR bytes NOT BETWEEN 1 AND 10485760
  THEN RETURN 'EMP-DOCUMENTO-ARCHIVO-INVALIDO'; END IF;

  INSERT INTO public.empleado_documentos
    (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por, clasificacion)
  VALUES (objetivo, nombre, ruta, nombre, mime, bytes,
          NULLIF(pg_catalog.current_setting('app.usuario_id', true), '')::uuid, 'PENDIENTE');
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.autorizado_documentos_legajo(bigint),
  private.puede_consultar_documentos_legajo(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON FUNCTION private.clasificar_documento_legajo(bigint, bigint, boolean),
  private.documento_legajo_para_descarga(bigint, bigint, boolean)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.clasificar_documento_legajo(bigint, bigint, boolean),
  private.documento_legajo_para_descarga(bigint, bigint, boolean),
  private.documento_legajo_para_descarga(bigint, bigint),
  private.listar_documentos_legajo(bigint) TO rrhh_app;
