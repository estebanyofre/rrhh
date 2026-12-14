-- TK-73 · RN-LIC-01 a 06 (UC-85 a 89, ADR 0029): licencias diferenciadas de
-- faltas y vacaciones. Catálogo de tipos por empresa con semilla LCT mínima,
-- solicitud propia y carga autorizada con control de solapamiento, revisión
-- humana (el tipo con certificado exige constancia presentada y RRHH lo
-- resuelve), datos operativos para el jefe y novedades para el estudio. Una
-- licencia aprobada nunca genera una falta ni un descuento (RN-LIC-06).

CREATE TABLE public.tipos_licencia (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES public.empresas("id") ON DELETE RESTRICT,
  "codigo" text NOT NULL,
  "nombre" text NOT NULL,
  "unidad" text NOT NULL DEFAULT 'CORRIDOS',
  "dias" smallint,
  "remunerada" boolean NOT NULL DEFAULT true,
  "exige_certificado" boolean NOT NULL DEFAULT false,
  "categoria" text NOT NULL DEFAULT 'OTRA',
  "activa" boolean NOT NULL DEFAULT true,
  "creado_en" timestamptz NOT NULL DEFAULT now(),
  "actualizado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "tipos_licencia_codigo_no_vacio" CHECK (btrim("codigo") <> ''),
  CONSTRAINT "tipos_licencia_nombre_no_vacio" CHECK (btrim("nombre") <> ''),
  CONSTRAINT "tipos_licencia_unidad_valida" CHECK ("unidad" IN ('CORRIDOS', 'HABILES')),
  CONSTRAINT "tipos_licencia_categoria_valida"
    CHECK ("categoria" IN ('ESPECIAL', 'ENFERMEDAD_INCULPABLE', 'MATERNIDAD', 'OTRA')),
  CONSTRAINT "tipos_licencia_dias_validos" CHECK ("dias" IS NULL OR "dias" >= 1)
);--> statement-breakpoint

CREATE UNIQUE INDEX tipos_licencia_empresa_codigo_unico
  ON public.tipos_licencia (empresa_id, codigo);--> statement-breakpoint

CREATE TABLE public.solicitudes_licencia (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE RESTRICT,
  "tipo_licencia_id" bigint NOT NULL REFERENCES public.tipos_licencia("id") ON DELETE RESTRICT,
  "fecha_desde" date NOT NULL,
  "fecha_hasta" date NOT NULL,
  "dias" smallint NOT NULL,
  "estado" public.estado_solicitud NOT NULL DEFAULT 'SOLICITADA',
  "motivo" text,
  "certificado_presentado" boolean NOT NULL DEFAULT false,
  "origen" text NOT NULL,
  "solicitada_por" uuid REFERENCES public.usuarios("id"),
  "solicitada_en" timestamptz,
  "revisada_por" uuid REFERENCES public.usuarios("id"),
  "revisada_en" timestamptz,
  "motivo_rechazo" text,
  "cancelada_por" uuid REFERENCES public.usuarios("id"),
  "cancelada_en" timestamptz,
  "comentario_cancelacion" text,
  CONSTRAINT "solicitudes_licencia_fechas_validas" CHECK ("fecha_hasta" >= "fecha_desde"),
  CONSTRAINT "solicitudes_licencia_dias_corridos"
    CHECK ("dias" = ("fecha_hasta" - "fecha_desde") + 1),
  CONSTRAINT "solicitudes_licencia_origen_valido" CHECK ("origen" IN ('PROPIA', 'AUTORIZADA')),
  CONSTRAINT "solicitudes_licencia_rechazo_con_motivo"
    CHECK (("estado" = 'RECHAZADA') = ("motivo_rechazo" IS NOT NULL))
);--> statement-breakpoint

CREATE INDEX solicitudes_licencia_empleado_estado_idx
  ON public.solicitudes_licencia (empleado_id, estado, fecha_desde);--> statement-breakpoint

CREATE INDEX solicitudes_licencia_tipo_idx
  ON public.solicitudes_licencia (tipo_licencia_id);--> statement-breakpoint

-- RN-LIC-01: catálogo inicial según los mínimos de la LCT (arts. 158, 177 y
-- 208–210). Nace con la empresa por trigger, como la escala de antigüedad
-- (20261212180000): el backfill solo cubre a las existentes al migrar y un
-- insert posterior (seed o alta real) también recibe los tipos. Es editable
-- después por licencias:administrar; el convenio puede mejorarlos (TK-70).
CREATE FUNCTION private.cargar_tipos_licencia_iniciales(empresa bigint)
RETURNS void LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.tipos_licencia (empresa_id, codigo, nombre, unidad, dias, remunerada, exige_certificado, categoria)
  SELECT empresa, v.codigo, v.nombre, v.unidad, v.dias, v.remunerada, v.exige_certificado, v.categoria
  FROM (VALUES
    ('NACIMIENTO', 'Nacimiento de hijo/a', 'CORRIDOS', 2::smallint, true, false, 'ESPECIAL'),
    ('MATRIMONIO', 'Matrimonio', 'CORRIDOS', 10::smallint, true, false, 'ESPECIAL'),
    ('DUELO_FAMILIAR', 'Fallecimiento de familiar cercano', 'CORRIDOS', 3::smallint, true, false, 'ESPECIAL'),
    ('DUELO_HERMANO', 'Fallecimiento de hermano/a', 'CORRIDOS', 1::smallint, true, false, 'ESPECIAL'),
    ('EXAMEN', 'Examen de enseñanza media o terciaria', 'CORRIDOS', 2::smallint, true, false, 'ESPECIAL'),
    ('MUDANZA', 'Mudanza de domicilio', 'CORRIDOS', 1::smallint, true, false, 'ESPECIAL'),
    ('MATERNIDAD', 'Maternidad', 'CORRIDOS', 90::smallint, true, false, 'MATERNIDAD'),
    ('ENFERMEDAD', 'Enfermedad inculpable', 'CORRIDOS', NULL::smallint, true, true, 'ENFERMEDAD_INCULPABLE')
  ) AS v(codigo, nombre, unidad, dias, remunerada, exige_certificado, categoria)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tipos_licencia t WHERE t.empresa_id = empresa
  );
$$;--> statement-breakpoint

CREATE FUNCTION private.inicializar_tipos_licencia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.cargar_tipos_licencia_iniciales(NEW.id);
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER inicializar_tipos_licencia AFTER INSERT ON public.empresas
FOR EACH ROW EXECUTE FUNCTION private.inicializar_tipos_licencia();--> statement-breakpoint

SELECT private.cargar_tipos_licencia_iniciales(id) FROM public.empresas;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.cargar_tipos_licencia_iniciales(bigint), private.inicializar_tipos_licencia()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- Transiciones de estado (misma tabla de verdad que las vacaciones).
CREATE FUNCTION private.validar_transicion_solicitud_licencia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.estado IS DISTINCT FROM NEW.estado AND NOT (
    (OLD.estado = 'SOLICITADA' AND NEW.estado IN ('APROBADA', 'RECHAZADA', 'CANCELADA'))
    OR (OLD.estado = 'APROBADA' AND NEW.estado = 'CANCELADA')
  ) THEN
    RAISE EXCEPTION 'Transición de estado inválida: % -> %', OLD.estado, NEW.estado
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER solicitudes_licencia_transiciones
BEFORE UPDATE OF estado ON public.solicitudes_licencia
FOR EACH ROW EXECUTE FUNCTION private.validar_transicion_solicitud_licencia();--> statement-breakpoint

-- RN-LIC-01 (UC-85): alta o edición de un tipo por código dentro de la empresa.
CREATE FUNCTION private.guardar_tipo_licencia(
  codigo_in text, nombre_in text, unidad_in text, dias_in smallint,
  remunerada_in boolean, exige_in boolean, categoria_in text
)
RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  destino bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:administrar' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF codigo_in IS NULL OR btrim(codigo_in) = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'LIC-TIPO-CODIGO-REQUERIDO'::text;
    RETURN;
  END IF;
  IF nombre_in IS NULL OR btrim(nombre_in) = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'LIC-TIPO-NOMBRE-REQUERIDO'::text;
    RETURN;
  END IF;
  IF COALESCE(unidad_in, 'CORRIDOS') NOT IN ('CORRIDOS', 'HABILES') THEN
    RETURN QUERY SELECT NULL::bigint, 'LIC-TIPO-UNIDAD-INVALIDA'::text;
    RETURN;
  END IF;
  IF COALESCE(categoria_in, 'OTRA') NOT IN ('ESPECIAL', 'ENFERMEDAD_INCULPABLE', 'MATERNIDAD', 'OTRA') THEN
    RETURN QUERY SELECT NULL::bigint, 'LIC-TIPO-CATEGORIA-INVALIDA'::text;
    RETURN;
  END IF;
  IF dias_in IS NOT NULL AND dias_in < 1 THEN
    RETURN QUERY SELECT NULL::bigint, 'LIC-TIPO-DIAS-INVALIDOS'::text;
    RETURN;
  END IF;

  INSERT INTO public.tipos_licencia (empresa_id, codigo, nombre, unidad, dias, remunerada, exige_certificado, categoria)
  VALUES (private.empresa_activa_id(), btrim(codigo_in), btrim(nombre_in), COALESCE(unidad_in, 'CORRIDOS'),
    dias_in, COALESCE(remunerada_in, true), COALESCE(exige_in, false), COALESCE(categoria_in, 'OTRA'))
  ON CONFLICT (empresa_id, codigo) DO UPDATE
  SET nombre = EXCLUDED.nombre, unidad = EXCLUDED.unidad, dias = EXCLUDED.dias,
      remunerada = EXCLUDED.remunerada, exige_certificado = EXCLUDED.exige_certificado,
      categoria = EXCLUDED.categoria, activa = true, actualizado_en = now()
  RETURNING tipos_licencia.id INTO destino;
  RETURN QUERY SELECT destino, NULL::text;
END;
$$;--> statement-breakpoint

-- RN-LIC-01 (UC-85): el catálogo completo de la empresa activa.
CREATE FUNCTION private.listar_tipos_licencia()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'licencias:leer' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', t.id, 'codigo', t.codigo, 'nombre', t.nombre, 'unidad', t.unidad,
      'dias', t.dias, 'remunerada', t.remunerada,
      'exigeCertificado', t.exige_certificado, 'categoria', t.categoria, 'activa', t.activa
    ) ORDER BY t.codigo, t.id)
    FROM public.tipos_licencia t
    WHERE t.empresa_id = private.empresa_activa_id()
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-LIC-01 (UC-85): desactivar un tipo sin solicitudes vivas.
CREATE FUNCTION private.desactivar_tipo_licencia(tipo bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  actual record;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT t.* INTO actual FROM public.tipos_licencia t
  WHERE t.id = tipo AND t.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIC-TIPO-NO-ENCONTRADO'; END IF;
  IF NOT actual.activa THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1 FROM public.solicitudes_licencia s
    WHERE s.tipo_licencia_id = tipo AND s.estado IN ('SOLICITADA', 'APROBADA') AND s.fecha_hasta >= hoy
  ) THEN RETURN 'LIC-TIPO-CON-SOLICITUDES'; END IF;

  UPDATE public.tipos_licencia SET activa = false, actualizado_en = now() WHERE id = tipo;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIC-02 (UC-86): solicitud propia o carga autorizada. El solapamiento se
-- controla contra licencias vivas y contra vacaciones aprobadas.
CREATE FUNCTION private.solicitar_licencia(
  objetivo bigint, tipo bigint, desde date, hasta date,
  motivo_in text, certificado_in boolean, origen_in text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  tipo_fila record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF origen_in NOT IN ('PROPIA', 'AUTORIZADA') THEN RETURN 'LIC-ORIGEN-INVALIDO'; END IF;
  IF origen_in = 'PROPIA' AND NOT ('licencias:solicitar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF origen_in = 'AUTORIZADA' AND NOT ('licencias:cargar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF desde IS NULL OR hasta IS NULL OR hasta < desde THEN RETURN 'LIC-FECHAS-INVALIDAS'; END IF;

  SELECT e.id, e.usuario_id INTO empleado
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  IF origen_in = 'PROPIA' AND actor.perfil IN ('EMPLEADO', 'JEFE_UNIDAD')
     AND empleado.usuario_id IS DISTINCT FROM actor.id THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  SELECT t.* INTO tipo_fila FROM public.tipos_licencia t
  WHERE t.id = tipo AND t.empresa_id = private.empresa_activa_id();
  IF NOT FOUND OR NOT tipo_fila.activa THEN RETURN 'LIC-TIPO-NO-DISPONIBLE'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.solicitudes_licencia s
    WHERE s.empleado_id = objetivo AND s.estado IN ('SOLICITADA', 'APROBADA')
      AND s.fecha_desde <= hasta AND desde <= s.fecha_hasta
  ) OR EXISTS (
    SELECT 1 FROM public.solicitudes_vacaciones v
    WHERE v.empleado_id = objetivo AND v.estado = 'APROBADA'
      AND v.fecha_desde <= hasta AND desde <= v.fecha_hasta
  ) THEN
    RETURN 'LIC-SOLAPADA';
  END IF;

  INSERT INTO public.solicitudes_licencia (
    empleado_id, tipo_licencia_id, fecha_desde, fecha_hasta, dias,
    motivo, certificado_presentado, origen, solicitada_por, solicitada_en
  ) VALUES (
    objetivo, tipo, desde, hasta, ((hasta - desde) + 1)::smallint,
    NULLIF(btrim(coalesce(motivo_in, '')), ''), COALESCE(certificado_in, false),
    origen_in, actor.id, now()
  );
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIC-03 (UC-87): aprobar. El tipo con certificado exige la constancia y
-- lo resuelve RRHH/ADMIN; el jefe solo resuelve tipos sin certificado.
CREATE FUNCTION private.aprobar_licencia(solicitud bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
  tipo_fila record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:aprobar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT s.* INTO sol FROM public.solicitudes_licencia s WHERE s.id = solicitud FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIC-NO-ENCONTRADA'; END IF;
  IF NOT private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, sol.empleado_id) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF sol.estado <> 'SOLICITADA' THEN RETURN 'LIC-TRANSICION-INVALIDA'; END IF;

  SELECT t.* INTO tipo_fila FROM public.tipos_licencia t WHERE t.id = sol.tipo_licencia_id;
  IF tipo_fila.exige_certificado AND actor.perfil = 'JEFE_UNIDAD' THEN
    RETURN 'LIC-CERTIFICADO-REQUIERE-RRHH';
  END IF;
  IF tipo_fila.exige_certificado AND NOT sol.certificado_presentado THEN
    RETURN 'LIC-CERTIFICADO-REQUERIDO';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.solicitudes_licencia s
    WHERE s.empleado_id = sol.empleado_id AND s.estado = 'APROBADA' AND s.id <> sol.id
      AND s.fecha_desde <= sol.fecha_hasta AND sol.fecha_desde <= s.fecha_hasta
  ) OR EXISTS (
    SELECT 1 FROM public.solicitudes_vacaciones v
    WHERE v.empleado_id = sol.empleado_id AND v.estado = 'APROBADA'
      AND v.fecha_desde <= sol.fecha_hasta AND sol.fecha_desde <= v.fecha_hasta
  ) THEN
    RETURN 'LIC-SOLAPADA';
  END IF;

  UPDATE public.solicitudes_licencia
  SET estado = 'APROBADA', revisada_por = actor.id, revisada_en = now(), motivo_rechazo = NULL
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIC-03 (UC-87): rechazar con motivo.
CREATE FUNCTION private.rechazar_licencia(solicitud bigint, motivo_in text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
  tipo_fila record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:aprobar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF motivo_in IS NULL OR btrim(motivo_in) = '' THEN RETURN 'LIC-MOTIVO-REQUERIDO'; END IF;

  SELECT s.* INTO sol FROM public.solicitudes_licencia s WHERE s.id = solicitud FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIC-NO-ENCONTRADA'; END IF;
  IF NOT private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, sol.empleado_id) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF sol.estado <> 'SOLICITADA' THEN RETURN 'LIC-TRANSICION-INVALIDA'; END IF;

  SELECT t.* INTO tipo_fila FROM public.tipos_licencia t WHERE t.id = sol.tipo_licencia_id;
  IF tipo_fila.exige_certificado AND actor.perfil = 'JEFE_UNIDAD' THEN
    RETURN 'LIC-CERTIFICADO-REQUIERE-RRHH';
  END IF;

  UPDATE public.solicitudes_licencia
  SET estado = 'RECHAZADA', revisada_por = actor.id, revisada_en = now(),
      motivo_rechazo = btrim(motivo_in)
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIC-05 (UC-89): cancelar. La propia sigue la regla de vacaciones
-- (solicitada siempre; aprobada solo antes del inicio); RRHH/ADMIN con
-- licencias:cargar cancelan cargas autorizadas con la misma regla de inicio.
CREATE FUNCTION private.cancelar_licencia(solicitud bigint, comentario_in text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  sol record;
  empleado_usuario uuid;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:solicitar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT s.* INTO sol FROM public.solicitudes_licencia s WHERE s.id = solicitud FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIC-NO-ENCONTRADA'; END IF;

  SELECT e.usuario_id INTO empleado_usuario FROM public.empleados e WHERE e.id = sol.empleado_id;
  IF empleado_usuario IS DISTINCT FROM actor.id
     AND NOT ('licencias:cargar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  IF sol.estado = 'SOLICITADA' THEN
    NULL;
  ELSIF sol.estado = 'APROBADA' AND hoy < sol.fecha_desde THEN
    NULL;
  ELSE
    RETURN 'LIC-TRANSICION-INVALIDA';
  END IF;

  UPDATE public.solicitudes_licencia
  SET estado = 'CANCELADA', cancelada_por = actor.id, cancelada_en = now(),
      comentario_cancelacion = NULLIF(btrim(coalesce(comentario_in, '')), '')
  WHERE id = sol.id;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LIC-03/04 (UC-87): cola de revisión. El jefe ve solo datos operativos:
-- sin motivo (el motivo nunca es diagnóstico, RN-LIC-04).
CREATE FUNCTION private.licencias_en_revision(pestania text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:aprobar' = ANY(actor.permisos)) THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.id, 'empleadoId', s.empleado_id,
      'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
      'unidad', COALESCE((
        SELECT min(un.nombre) FROM public.empleado_unidad_negocio u2
        JOIN public.unidades_negocio un ON un.id = u2.unidad_negocio_id
        WHERE u2.empleado_id = e.id AND u2.vigente_desde <= hoy
          AND (u2.vigente_hasta IS NULL OR u2.vigente_hasta >= hoy)), ''),
      'tipoNombre', t.nombre,
      'desde', s.fecha_desde, 'hasta', s.fecha_hasta, 'dias', s.dias,
      'estado', s.estado,
      'certificadoPresentado', s.certificado_presentado,
      'motivo', CASE WHEN actor.perfil = 'JEFE_UNIDAD' THEN NULL ELSE s.motivo END,
      'motivoRechazo', s.motivo_rechazo
    ) ORDER BY s.fecha_desde, s.id)
    FROM public.solicitudes_licencia s
    JOIN public.empleados e ON e.id = s.empleado_id
    JOIN public.tipos_licencia t ON t.id = s.tipo_licencia_id
    WHERE (CASE pestania
             WHEN 'pendientes' THEN s.estado = 'SOLICITADA'
             WHEN 'aprobadas' THEN s.estado = 'APROBADA'
             ELSE s.estado IN ('RECHAZADA', 'CANCELADA')
           END)
      AND private.alcance_solicitud_vacaciones(actor.perfil, actor.id, actor.unidades, s.empleado_id)
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- UC-86: licencias del propio empleado vinculado a la cuenta.
CREATE FUNCTION private.licencias_propias()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('licencias:leer' = ANY(actor.permisos)) THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.id, 'empleadoId', s.empleado_id,
      'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
      'unidad', '',
      'tipoNombre', t.nombre,
      'desde', s.fecha_desde, 'hasta', s.fecha_hasta, 'dias', s.dias,
      'estado', s.estado,
      'certificadoPresentado', s.certificado_presentado,
      'motivo', s.motivo,
      'motivoRechazo', s.motivo_rechazo
    ) ORDER BY s.fecha_desde, s.id)
    FROM public.solicitudes_licencia s
    JOIN public.empleados e ON e.id = s.empleado_id AND e.usuario_id = actor.id
    JOIN public.tipos_licencia t ON t.id = s.tipo_licencia_id
    WHERE e.empresa_id = private.empresa_activa_id()
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-LIC-06 (UC-88): novedad verificable de inicio de licencia, para que el
-- estudio liquide sin generar faltas ni descuentos.
CREATE FUNCTION private.novedades_inicio_licencias(desde date, hasta date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'licencias:administrar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;
  IF desde IS NULL OR hasta IS NULL OR hasta < desde THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'empleadoId', s.empleado_id, 'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
      'tipoNombre', t.nombre, 'desde', s.fecha_desde, 'hasta', s.fecha_hasta,
      'dias', s.dias, 'remunerada', t.remunerada
    ) ORDER BY s.fecha_desde, e.apellido, e.nombres)
    FROM public.solicitudes_licencia s
    JOIN public.empleados e ON e.id = s.empleado_id
    JOIN public.tipos_licencia t ON t.id = s.tipo_licencia_id
    WHERE s.estado = 'APROBADA'
      AND e.empresa_id = private.empresa_activa_id()
      AND s.fecha_desde BETWEEN desde AND hasta
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_tipo_licencia(text, text, text, smallint, boolean, boolean, text),
  private.listar_tipos_licencia(),
  private.desactivar_tipo_licencia(bigint),
  private.solicitar_licencia(bigint, bigint, date, date, text, boolean, text),
  private.aprobar_licencia(bigint),
  private.rechazar_licencia(bigint, text),
  private.cancelar_licencia(bigint, text),
  private.licencias_en_revision(text),
  private.licencias_propias(),
  private.novedades_inicio_licencias(date, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_tipo_licencia(text, text, text, smallint, boolean, boolean, text),
  private.listar_tipos_licencia(),
  private.desactivar_tipo_licencia(bigint),
  private.solicitar_licencia(bigint, bigint, date, date, text, boolean, text),
  private.aprobar_licencia(bigint),
  private.rechazar_licencia(bigint, text),
  private.cancelar_licencia(bigint, text),
  private.licencias_en_revision(text),
  private.licencias_propias(),
  private.novedades_inicio_licencias(date, date)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.tipos_licencia ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.solicitudes_licencia ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.tipos_licencia, public.solicitudes_licencia
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

CREATE TRIGGER auditar_tipos_licencia
  AFTER INSERT OR UPDATE OR DELETE ON public.tipos_licencia
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_solicitudes_licencia
  AFTER INSERT OR UPDATE OR DELETE ON public.solicitudes_licencia
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- Catálogo de permisos del módulo (la matriz vive en Permiso.ts).
INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
  ('licencias:solicitar', 'licencias', 'Solicitar licencias propias'),
  ('licencias:cargar', 'licencias', 'Cargar licencias autorizadas'),
  ('licencias:aprobar', 'licencias', 'Aprobar o rechazar licencias'),
  ('licencias:administrar', 'licencias', 'Administrar tipos de licencia y novedades'),
  ('licencias:leer', 'licencias', 'Consultar licencias')
ON CONFLICT (codigo) DO UPDATE
SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;--> statement-breakpoint

INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, pm.id
FROM (VALUES
  ('ADMIN', 'licencias:solicitar'),
  ('ADMIN', 'licencias:cargar'),
  ('ADMIN', 'licencias:aprobar'),
  ('ADMIN', 'licencias:administrar'),
  ('ADMIN', 'licencias:leer'),
  ('RRHH', 'licencias:solicitar'),
  ('RRHH', 'licencias:cargar'),
  ('RRHH', 'licencias:aprobar'),
  ('RRHH', 'licencias:administrar'),
  ('RRHH', 'licencias:leer'),
  ('JEFE_UNIDAD', 'licencias:solicitar'),
  ('JEFE_UNIDAD', 'licencias:aprobar'),
  ('JEFE_UNIDAD', 'licencias:leer'),
  ('EMPLEADO', 'licencias:solicitar'),
  ('EMPLEADO', 'licencias:leer')
) AS asignado(perfil, permiso)
JOIN public.perfiles p ON p.codigo = asignado.perfil
JOIN public.permisos pm ON pm.codigo = asignado.permiso
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- TK-73: el buscador de empleados suma el propósito licencias (carga
-- autorizada de RRHH/ADMIN). Se recrea la función con las mismas reglas y
-- la rama nueva.
CREATE OR REPLACE FUNCTION private.buscar_empleados_para_seleccion(
  busqueda text, proposito text, pagina integer, por_pagina integer
)
RETURNS TABLE (id bigint, legajo text, apellido text, nombres text, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH actor AS MATERIALIZED (
    SELECT c.*, (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy
    FROM private.contexto_usuario() c
    WHERE c.usuario_activo AND c.perfil_activo AND CASE proposito
      WHEN 'faltas' THEN 'faltas:registrar' = ANY(c.permisos)
      WHEN 'sanciones' THEN 'sanciones:registrar' = ANY(c.permisos)
      WHEN 'vacaciones' THEN 'vacaciones:solicitar' = ANY(c.permisos) OR 'vacaciones:aprobar' = ANY(c.permisos)
      WHEN 'horas' THEN 'horas:cargar' = ANY(c.permisos)
      WHEN 'licencias' THEN 'licencias:cargar' = ANY(c.permisos)
      WHEN 'invitacion' THEN 'usuarios:administrar' = ANY(c.permisos) AND c.perfil IN ('ADMIN', 'RRHH')
      ELSE false
    END
  ), en_mis_unidades AS (
    SELECT e.id
    FROM public.empleados e
    CROSS JOIN actor a
    WHERE e.fecha_ingreso <= a.hoy
      AND EXISTS (
        SELECT 1 FROM public.empleado_unidad_negocio u
        WHERE u.empleado_id = e.id AND u.unidad_negocio_id::text = ANY(a.unidades)
          AND u.vigente_desde <= a.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= a.hoy)
      )
  ), elegibles AS (
    SELECT e.id, e.legajo, e.apellido, e.nombres
    FROM public.empleados e
    CROSS JOIN actor a
    WHERE CASE proposito
      WHEN 'faltas' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'sanciones' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'vacaciones' THEN a.perfil IN ('ADMIN', 'RRHH')
        OR (a.perfil = 'JEFE_UNIDAD' AND e.id IN (SELECT id FROM en_mis_unidades))
        OR (a.perfil = 'EMPLEADO' AND e.usuario_id = a.id)
      WHEN 'horas' THEN e.fecha_ingreso <= a.hoy
        AND (a.perfil <> 'JEFE_UNIDAD' OR e.id IN (SELECT id FROM en_mis_unidades))
      WHEN 'licencias' THEN a.perfil IN ('ADMIN', 'RRHH') AND e.fecha_ingreso <= a.hoy
      WHEN 'invitacion' THEN e.usuario_id IS NULL AND private.puede_leer_empleado(e.id, e.usuario_id)
      ELSE false
    END
      AND (busqueda IS NULL OR busqueda = ''
        OR strpos(private.normalizar_texto(e.nombres || ' ' || e.apellido), private.normalizar_texto(busqueda)) > 0
        OR strpos(private.normalizar_texto(e.apellido || ' ' || e.nombres), private.normalizar_texto(busqueda)) > 0
        OR strpos(lower(e.legajo), lower(busqueda)) > 0)
  )
  SELECT e.id, e.legajo, e.apellido, e.nombres, count(*) OVER () AS total
  FROM elegibles e
  ORDER BY e.apellido, e.nombres, e.id
  LIMIT COALESCE(NULLIF(por_pagina, 0), 10)
  OFFSET GREATEST(COALESCE(pagina, 1) - 1, 0) * COALESCE(NULLIF(por_pagina, 0), 10)
$$;--> statement-breakpoint
