-- TK-77 · RN-LEG-01 a 06 (UC-97 a 100, ADR 0033): ciclo de vida del legajo.
-- Historial de vínculos con antigüedad reconocida (art. 18), fin del
-- período de prueba (art. 92 bis), registración ante ARCA (art. 52) y
-- entrega de certificados del egreso a 45 días hábiles (art. 80).

ALTER TABLE public.empleados
  ADD COLUMN "registracion_estado" text NOT NULL DEFAULT 'PENDIENTE',
  ADD COLUMN "registracion_constancia" text,
  ADD COLUMN "registrada_en" timestamptz,
  ADD COLUMN "fin_prueba" date;--> statement-breakpoint

ALTER TABLE public.empleados
  ADD CONSTRAINT "empleados_registracion_estado_valido"
    CHECK ("registracion_estado" IN ('PENDIENTE', 'REGISTRADA'));--> statement-breakpoint

CREATE TABLE public.vinculos_empleado (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE CASCADE,
  "desde" date NOT NULL,
  "hasta" date,
  "motivo_baja" text,
  "registrado_por" uuid REFERENCES public.usuarios("id"),
  "registrado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "vinculos_empleado_rango_valido"
    CHECK ("hasta" IS NULL OR "hasta" >= "desde")
);--> statement-breakpoint

CREATE UNIQUE INDEX vinculos_empleado_unico_abierto
  ON public.vinculos_empleado (empleado_id) WHERE hasta IS NULL;--> statement-breakpoint

CREATE INDEX vinculos_empleado_empleado_idx
  ON public.vinculos_empleado (empleado_id, desde);--> statement-breakpoint

CREATE TABLE public.certificados_entregados (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE RESTRICT,
  "tipo" text NOT NULL,
  "canal" text NOT NULL,
  "fecha_entrega" date NOT NULL,
  "evidencia" text,
  "registrado_por" uuid REFERENCES public.usuarios("id"),
  "registrado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "certificados_tipo_valido"
    CHECK ("tipo" IN ('TRABAJO', 'SEGURIDAD_SOCIAL', 'CAPACITACIONES', 'COMPLETO')),
  CONSTRAINT "certificados_canal_valido"
    CHECK ("canal" IN ('FISICO_SEDE', 'DIGITAL', 'ARCA_WEB'))
);--> statement-breakpoint

CREATE INDEX certificados_entregados_empleado_idx
  ON public.certificados_entregados (empleado_id, fecha_entrega);--> statement-breakpoint

-- RN-LEG-02 (art. 92 bis): el fin del período de prueba base (6 meses) nace
-- con el alta; el reingreso no abre uno nuevo.
CREATE FUNCTION private.fijar_fin_prueba()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF NEW.fin_prueba IS NULL AND NEW.fecha_egreso IS NULL THEN
    NEW.fin_prueba := (NEW.fecha_ingreso + INTERVAL '6 months')::date;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER fijar_fin_prueba_empleado
BEFORE INSERT ON public.empleados
FOR EACH ROW EXECUTE FUNCTION private.fijar_fin_prueba();--> statement-breakpoint

REVOKE ALL ON FUNCTION private.fijar_fin_prueba()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-LEG-01: cada alta abre su vínculo; la baja (función existente) lo cierra
-- vía el trigger sobre empleados más abajo.
CREATE FUNCTION private.inicializar_vinculo_empleado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.vinculos_empleado (empleado_id, desde, hasta, registrado_por)
  VALUES (NEW.id, NEW.fecha_ingreso, NEW.fecha_egreso, NULL)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER inicializar_vinculo_empleado
AFTER INSERT ON public.empleados
FOR EACH ROW EXECUTE FUNCTION private.inicializar_vinculo_empleado();--> statement-breakpoint

REVOKE ALL ON FUNCTION private.inicializar_vinculo_empleado()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- La baja cierra el vínculo abierto en la fecha de egreso (RN-EMP-08).
CREATE FUNCTION private.cerrar_vinculo_al_egresar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.fecha_egreso IS NOT NULL AND OLD.fecha_egreso IS NULL THEN
    UPDATE public.vinculos_empleado
    SET hasta = NEW.fecha_egreso
    WHERE empleado_id = NEW.id AND hasta IS NULL;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER cerrar_vinculo_al_egresar
AFTER UPDATE OF fecha_egreso ON public.empleados
FOR EACH ROW EXECUTE FUNCTION private.cerrar_vinculo_al_egresar();--> statement-breakpoint

REVOKE ALL ON FUNCTION private.cerrar_vinculo_al_egresar()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- Backfill: vínculos de los legajos existentes y fin de prueba de los activos.
INSERT INTO public.vinculos_empleado (empleado_id, desde, hasta)
SELECT e.id, e.fecha_ingreso, e.fecha_egreso FROM public.empleados e
WHERE NOT EXISTS (SELECT 1 FROM public.vinculos_empleado v WHERE v.empleado_id = e.id);--> statement-breakpoint

UPDATE public.empleados
SET fin_prueba = (fecha_ingreso + INTERVAL '6 months')::date
WHERE fin_prueba IS NULL AND fecha_egreso IS NULL;--> statement-breakpoint

-- RN-LEG-05 (art. 80): vencimiento = egreso + 45 días hábiles (lunes a viernes).
CREATE FUNCTION private.vencimiento_certificado(fecha_egreso_in date)
RETURNS date
LANGUAGE plpgsql IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  restantes integer := 45;
  actual date := fecha_egreso_in;
BEGIN
  WHILE restantes > 0 LOOP
    actual := actual + 1;
    IF EXTRACT(ISODOW FROM actual) BETWEEN 1 AND 5 THEN
      restantes := restantes - 1;
    END IF;
  END LOOP;
  RETURN actual;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.vencimiento_certificado(date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-LEG-02 (UC-97): reingreso del legajo egresado. Sin nuevo período de
-- prueba (art. 92 bis: ya se usó con este trabajador); la antigüedad
-- reconocida surge de los vínculos cerrados (art. 18), sin tocarla acá.
-- La cuenta/membresía no se reactivan: eso sigue su propio circuito.
CREATE FUNCTION private.registrar_reingreso(
  objetivo bigint, inicio date, unidad_in bigint, categoria_in bigint
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  legajo record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF inicio IS NULL THEN RETURN 'LEG-FECHAS-INVALIDAS'; END IF;

  SELECT e.* INTO legajo
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
    AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE OF e;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  IF legajo.fecha_egreso IS NULL THEN RETURN 'LEG-NO-EGRESADO'; END IF;
  IF inicio <= legajo.fecha_egreso THEN RETURN 'LEG-FECHAS-INVALIDAS'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.unidades_negocio u
    WHERE u.id = unidad_in AND u.empresa_id = legajo.empresa_id AND u.activa
  ) OR NOT EXISTS (
    SELECT 1 FROM public.categorias c
    WHERE c.id = categoria_in AND c.empresa_id = legajo.empresa_id AND c.activa
  ) THEN
    RETURN 'LEG-ASIGNACION-INVALIDA';
  END IF;

  UPDATE public.empleados
  SET fecha_ingreso = inicio, fecha_egreso = NULL, fin_prueba = NULL
  WHERE id = objetivo;

  INSERT INTO public.vinculos_empleado (empleado_id, desde, registrado_por)
  VALUES (objetivo, inicio, actor.id);

  UPDATE public.empleado_unidad_negocio
  SET vigente_hasta = inicio - 1
  WHERE empleado_id = objetivo AND vigente_hasta IS NULL AND vigente_desde < inicio;
  UPDATE public.empleado_categorias
  SET vigente_hasta = inicio - 1
  WHERE empleado_id = objetivo AND vigente_hasta IS NULL AND vigente_desde < inicio;

  INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
  VALUES (objetivo, unidad_in, inicio);

  INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
  VALUES (objetivo, categoria_in, inicio);
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LEG-03 (UC-98): constancia de registración ante ARCA.
CREATE FUNCTION private.guardar_constancia_registracion(objetivo bigint, constancia_in text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF constancia_in IS NULL OR btrim(constancia_in) = '' THEN RETURN 'LEG-CONSTANCIA-REQUERIDA'; END IF;

  UPDATE public.empleados
  SET registracion_estado = 'REGISTRADA', registracion_constancia = btrim(constancia_in),
      registrada_en = now()
  WHERE id = objetivo AND empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LEG-05 (UC-99): evidencia de entrega de certificados tras el egreso.
CREATE FUNCTION private.registrar_entrega_certificado(
  objetivo bigint, tipo_in text, canal_in text, fecha_in date, evidencia_in text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  legajo record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF tipo_in NOT IN ('TRABAJO', 'SEGURIDAD_SOCIAL', 'CAPACITACIONES', 'COMPLETO') THEN
    RETURN 'LEG-TIPO-INVALIDO';
  END IF;
  IF canal_in NOT IN ('FISICO_SEDE', 'DIGITAL', 'ARCA_WEB') THEN
    RETURN 'LEG-CANAL-INVALIDO';
  END IF;
  IF fecha_in IS NULL THEN RETURN 'LEG-FECHA-INVALIDA'; END IF;

  SELECT e.* INTO legajo
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
    AND private.puede_leer_empleado(e.id, e.usuario_id);
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  IF legajo.fecha_egreso IS NULL THEN RETURN 'LEG-SIN-EGRESO'; END IF;

  INSERT INTO public.certificados_entregados (
    empleado_id, tipo, canal, fecha_entrega, evidencia, registrado_por
  ) VALUES (
    objetivo, tipo_in, canal_in, fecha_in, NULLIF(btrim(coalesce(evidencia_in, '')), ''), actor.id
  );
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LEG-06 (UC-100): pendientes de registración y de certificados con plazo.
CREATE FUNCTION private.pendientes_legajo()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'altasPendientes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'empleadoId', e.id, 'legajo', e.legajo,
        'empleado', e.apellido || ', ' || e.nombres,
        'fechaIngreso', e.fecha_ingreso, 'finPrueba', e.fin_prueba
      ) ORDER BY e.fecha_ingreso, e.id)
      FROM public.empleados e
      WHERE e.empresa_id = private.empresa_activa_id()
        AND e.fecha_egreso IS NULL AND e.registracion_estado = 'PENDIENTE'
    ), '[]'::jsonb),
    'certificadosPendientes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'empleadoId', e.id, 'legajo', e.legajo,
        'empleado', e.apellido || ', ' || e.nombres,
        'fechaEgreso', e.fecha_egreso,
        'venceEl', private.vencimiento_certificado(e.fecha_egreso)
      ) ORDER BY e.fecha_egreso, e.id)
      FROM public.empleados e
      WHERE e.empresa_id = private.empresa_activa_id()
        AND e.fecha_egreso IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.certificados_entregados c WHERE c.empleado_id = e.id
        )
    ), '[]'::jsonb)
  );
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.registrar_reingreso(bigint, date, bigint, bigint),
  private.guardar_constancia_registracion(bigint, text),
  private.registrar_entrega_certificado(bigint, text, text, date, text),
  private.pendientes_legajo()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_reingreso(bigint, date, bigint, bigint),
  private.guardar_constancia_registracion(bigint, text),
  private.registrar_entrega_certificado(bigint, text, text, date, text),
  private.pendientes_legajo()
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.vinculos_empleado ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.certificados_entregados ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.vinculos_empleado, public.certificados_entregados
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

CREATE TRIGGER auditar_vinculos_empleado
  AFTER INSERT OR UPDATE OR DELETE ON public.vinculos_empleado
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_certificados_entregados
  AFTER INSERT OR UPDATE OR DELETE ON public.certificados_entregados
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- TK-77 · RN-LEG-01/03/04 (UC-13): el detalle suma registración, fin de
-- prueba y antigüedad reconocida (sin sustituir la fecha de ingreso).
DROP FUNCTION IF EXISTS private.consultar_legajo(bigint);--> statement-breakpoint

CREATE FUNCTION private.consultar_legajo(objetivo bigint)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, categoria text, fecha_ingreso date, fecha_egreso date, telefono text,
  regimen_laboral text, forma_pago text, porcentaje_mt numeric, servicio_validado boolean,
  registracion_estado text, registracion_constancia text, fin_prueba date,
  antiguedad_reconocida_dias integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id, e.legajo, e.nombres, e.apellido, e.dni, u.nombre, c.nombre, e.fecha_ingreso, e.fecha_egreso, e.telefono,
    CASE WHEN al.id IS NULL THEN NULL
      ELSE al.regimen
        || CASE WHEN al.convenio IS NOT NULL THEN ' · ' || al.convenio ELSE '' END
        || CASE WHEN est.nombre IS NOT NULL THEN ' · ' || est.nombre ELSE '' END
    END AS regimen_laboral,
    fp.nombre AS forma_pago,
    fp.porcentaje_mt AS porcentaje_mt,
    EXISTS (
      SELECT 1 FROM public.validaciones_servicio_independiente v
      WHERE v.empleado_id = e.id
        AND v.vigente_desde <= fecha.hoy
        AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= fecha.hoy)
    ) AS servicio_validado,
    e.registracion_estado, e.registracion_constancia, e.fin_prueba,
    CASE
      WHEN NOT EXISTS (SELECT 1 FROM public.vinculos_empleado v WHERE v.empleado_id = e.id AND v.hasta IS NOT NULL)
        THEN 0
      WHEN e.fecha_ingreso > (SELECT max(v.hasta) + INTERVAL '24 months'
            FROM public.vinculos_empleado v WHERE v.empleado_id = e.id AND v.hasta IS NOT NULL)::date
        THEN 0
      ELSE COALESCE((
        SELECT sum(v.hasta - v.desde + 1)::integer FROM public.vinculos_empleado v
        WHERE v.empleado_id = e.id AND v.hasta IS NOT NULL), 0)
    END AS antiguedad_reconocida_dias
  FROM public.empleados e
  CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
  LEFT JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
    AND eu.vigente_desde <= fecha.hoy AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.unidades_negocio u ON u.id = eu.unidad_negocio_id
  LEFT JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
    AND ec.vigente_desde <= fecha.hoy AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.categorias c ON c.id = ec.categoria_id
  LEFT JOIN public.empleado_asignacion_laboral al ON al.empleado_id = e.id
    AND al.vigente_desde <= fecha.hoy AND (al.vigente_hasta IS NULL OR al.vigente_hasta >= fecha.hoy)
  LEFT JOIN public.establecimientos est ON est.id = al.establecimiento_id
  LEFT JOIN public.formas_pago fp ON fp.id = e.forma_pago_default_id
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.consultar_legajo(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_legajo(bigint) TO rrhh_app;--> statement-breakpoint
