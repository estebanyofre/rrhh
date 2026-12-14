-- TK-75 · RN-MIX-01 a 05 (UC-92/93, ADR 0031): el reparto con parte
-- monotributista exige validación registrada de servicio independiente
-- (RRHH con fuente del estudio) para las líneas nuevas; los servicios
-- genuinos se pagan por un circuito separado con comprobante. Lo histórico
-- no se reclasifica.

CREATE TABLE public.validaciones_servicio_independiente (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE RESTRICT,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  "fuente" text NOT NULL,
  "validado_por" text,
  "motivo" text,
  "registrado_por" uuid REFERENCES public.usuarios("id"),
  "registrado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "validaciones_servicio_fuente_no_vacia" CHECK (btrim("fuente") <> ''),
  CONSTRAINT "validaciones_servicio_rango_valido"
    CHECK ("vigente_hasta" IS NULL OR "vigente_hasta" >= "vigente_desde")
);--> statement-breakpoint

CREATE UNIQUE INDEX validaciones_servicio_unica_vigente
  ON public.validaciones_servicio_independiente (empleado_id) WHERE vigente_hasta IS NULL;--> statement-breakpoint

CREATE INDEX validaciones_servicio_empleado_idx
  ON public.validaciones_servicio_independiente (empleado_id);--> statement-breakpoint

CREATE TABLE public.pagos_servicio_independiente (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES public.empresas("id") ON DELETE RESTRICT,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE RESTRICT,
  "fecha" date NOT NULL,
  "importe" bigint NOT NULL,
  "comprobante_tipo" text NOT NULL,
  "comprobante_numero" text NOT NULL,
  "concepto" text NOT NULL,
  "registrado_por" uuid REFERENCES public.usuarios("id"),
  "registrado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "pagos_servicio_importe_positivo" CHECK ("importe" > 0),
  CONSTRAINT "pagos_servicio_tipo_no_vacio" CHECK (btrim("comprobante_tipo") <> ''),
  CONSTRAINT "pagos_servicio_numero_no_vacio" CHECK (btrim("comprobante_numero") <> ''),
  CONSTRAINT "pagos_servicio_concepto_no_vacio" CHECK (btrim("concepto") <> '')
);--> statement-breakpoint

CREATE INDEX pagos_servicio_empresa_fecha_idx
  ON public.pagos_servicio_independiente (empresa_id, fecha);--> statement-breakpoint

-- RN-MIX-01 (UC-92): RRHH registra la validación con fuente y vigencia;
-- cierra la abierta el día previo, como la asignación laboral (TK-70).
CREATE FUNCTION private.guardar_validacion_servicio(
  objetivo bigint, inicio date, fuente_in text, validado_por_in text, motivo_in text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  legajo record;
  anterior record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF fuente_in IS NULL OR btrim(fuente_in) = '' THEN RETURN 'MIX-FUENTE-REQUERIDA'; END IF;
  IF inicio IS NULL THEN RETURN 'EMP-VIGENCIA-SOLAPADA'; END IF;

  SELECT e.* INTO legajo
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
    AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE OF e;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  IF inicio < legajo.fecha_ingreso
     OR (legajo.fecha_egreso IS NOT NULL AND inicio > legajo.fecha_egreso) THEN
    RETURN 'EMP-VIGENCIA-SOLAPADA';
  END IF;

  SELECT v.id, v.vigente_desde INTO anterior
  FROM public.validaciones_servicio_independiente v
  WHERE v.empleado_id = objetivo AND v.vigente_hasta IS NULL
  FOR UPDATE;
  IF FOUND AND inicio <= anterior.vigente_desde THEN
    RETURN 'EMP-VIGENCIA-SOLAPADA';
  END IF;

  IF FOUND THEN
    UPDATE public.validaciones_servicio_independiente
    SET vigente_hasta = inicio - 1 WHERE id = anterior.id;
  END IF;
  INSERT INTO public.validaciones_servicio_independiente (
    empleado_id, vigente_desde, fuente, validado_por, motivo, registrado_por
  ) VALUES (
    objetivo, inicio, btrim(fuente_in), NULLIF(btrim(coalesce(validado_por_in, '')), ''),
    NULLIF(btrim(coalesce(motivo_in, '')), ''), actor.id
  );
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-MIX-02: empleados de la empresa activa con validación vigente en la
-- fecha pedida (para la generación de planillas).
CREATE FUNCTION private.validaciones_servicio_vigentes(fecha date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'planilla:generar' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(v.empleado_id ORDER BY v.empleado_id)
    FROM public.validaciones_servicio_independiente v
    JOIN public.empleados e ON e.id = v.empleado_id
    WHERE e.empresa_id = private.empresa_activa_id()
      AND v.vigente_desde <= fecha
      AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= fecha)
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-MIX-02: fecha de inicio de un período de la empresa activa (para el
-- gate de la generación, sin lectura directa de periodos_liquidacion).
CREATE FUNCTION private.fecha_desde_periodo(periodo bigint)
RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT pe.fecha_desde
  FROM public.periodos_liquidacion pe
  WHERE pe.id = periodo AND pe.empresa_id = private.empresa_activa_id()
$$;--> statement-breakpoint

-- RN-MIX-01/04 (UC-92): estado de la validación y de la forma de pago del
-- legajo, para la advertencia visible del caso dudoso.
CREATE FUNCTION private.estado_servicio_independiente(objetivo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  legajo record;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  valida record;
  esta_validado boolean;
BEGIN
  SELECT e.* INTO legajo
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
    AND private.puede_leer_empleado(e.id, e.usuario_id);
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT v.vigente_desde, v.fuente INTO valida
  FROM public.validaciones_servicio_independiente v
  WHERE v.empleado_id = objetivo
    AND v.vigente_desde <= hoy AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= hoy)
  ORDER BY v.vigente_desde DESC
  LIMIT 1;
  esta_validado := FOUND;

  RETURN jsonb_build_object(
    'validado', esta_validado,
    'vigenteDesde', CASE WHEN esta_validado THEN valida.vigente_desde::text ELSE NULL END,
    'fuente', CASE WHEN esta_validado THEN valida.fuente ELSE NULL END,
    'formaPagoId', legajo.forma_pago_default_id,
    'porcentajeMt', (SELECT fp.porcentaje_mt FROM public.formas_pago fp WHERE fp.id = legajo.forma_pago_default_id)
  );
END;
$$;--> statement-breakpoint

-- RN-MIX-03 (UC-93): pago del circuito separado. Exige validación vigente
-- en su fecha: un servicio independiente sin validar no se paga por acá.
CREATE FUNCTION private.registrar_pago_servicio(
  objetivo bigint, fecha_in date, importe_in bigint,
  tipo_in text, numero_in text, concepto_in text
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
     OR NOT ('servicios:registrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF importe_in IS NULL OR importe_in <= 0 THEN RETURN 'MIX-IMPORTE-INVALIDO'; END IF;
  IF tipo_in IS NULL OR btrim(tipo_in) = '' OR numero_in IS NULL OR btrim(numero_in) = ''
     OR concepto_in IS NULL OR btrim(concepto_in) = '' THEN
    RETURN 'SER-COMPROBANTE-REQUERIDO';
  END IF;
  IF fecha_in IS NULL THEN RETURN 'MIX-FECHA-INVALIDA'; END IF;

  SELECT e.* INTO legajo
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.validaciones_servicio_independiente v
    WHERE v.empleado_id = objetivo
      AND v.vigente_desde <= fecha_in
      AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= fecha_in)
  ) THEN
    RETURN 'MIX-SERVICIO-SIN-VALIDACION';
  END IF;

  INSERT INTO public.pagos_servicio_independiente (
    empresa_id, empleado_id, fecha, importe, comprobante_tipo, comprobante_numero, concepto, registrado_por
  ) VALUES (
    private.empresa_activa_id(), objetivo, fecha_in, importe_in,
    btrim(tipo_in), btrim(numero_in), btrim(concepto_in), actor.id
  );
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- UC-93: pagos del circuito separado en un rango.
CREATE FUNCTION private.listar_pagos_servicio(desde_in date, hasta_in date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND ('servicios:registrar' = ANY(actor.permisos) OR 'servicios:leer' = ANY(actor.permisos))
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', pa.id, 'empleadoId', pa.empleado_id, 'legajo', e.legajo,
      'empleado', e.apellido || ', ' || e.nombres, 'fecha', pa.fecha,
      'importeCentavos', pa.importe, 'comprobanteTipo', pa.comprobante_tipo,
      'comprobanteNumero', pa.comprobante_numero, 'concepto', pa.concepto
    ) ORDER BY pa.fecha DESC, pa.id DESC)
    FROM public.pagos_servicio_independiente pa
    JOIN public.empleados e ON e.id = pa.empleado_id
    WHERE pa.empresa_id = private.empresa_activa_id()
      AND (desde_in IS NULL OR pa.fecha >= desde_in)
      AND (hasta_in IS NULL OR pa.fecha <= hasta_in)
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_validacion_servicio(bigint, date, text, text, text),
  private.fecha_desde_periodo(bigint),
  private.validaciones_servicio_vigentes(date),
  private.estado_servicio_independiente(bigint),
  private.registrar_pago_servicio(bigint, date, bigint, text, text, text),
  private.listar_pagos_servicio(date, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_validacion_servicio(bigint, date, text, text, text),
  private.fecha_desde_periodo(bigint),
  private.validaciones_servicio_vigentes(date),
  private.estado_servicio_independiente(bigint),
  private.registrar_pago_servicio(bigint, date, bigint, text, text, text),
  private.listar_pagos_servicio(date, date)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.validaciones_servicio_independiente ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.pagos_servicio_independiente ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.validaciones_servicio_independiente, public.pagos_servicio_independiente
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

CREATE TRIGGER auditar_validaciones_servicio
  AFTER INSERT OR UPDATE OR DELETE ON public.validaciones_servicio_independiente
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_pagos_servicio
  AFTER INSERT OR UPDATE OR DELETE ON public.pagos_servicio_independiente
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- TK-75 · RN-MIX-04 (UC-13): el detalle del legajo suma la forma de pago
-- (con su % monotributista) y si hay validación vigente hoy. Se recrea la
-- función porque CREATE OR REPLACE no admite cambiar el retorno.
DROP FUNCTION IF EXISTS private.consultar_legajo(bigint);--> statement-breakpoint

CREATE FUNCTION private.consultar_legajo(objetivo bigint)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, categoria text, fecha_ingreso date, fecha_egreso date, telefono text,
  regimen_laboral text, forma_pago text, porcentaje_mt numeric, servicio_validado boolean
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
    ) AS servicio_validado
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

-- TK-75: el buscador suma el propósito servicios (solo legajos con
-- validación vigente, para el circuito separado).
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
      WHEN 'servicios' THEN 'servicios:registrar' = ANY(c.permisos)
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
      WHEN 'servicios' THEN a.perfil IN ('ADMIN', 'RRHH') AND e.fecha_ingreso <= a.hoy
        AND EXISTS (
          SELECT 1 FROM public.validaciones_servicio_independiente v
          WHERE v.empleado_id = e.id
            AND v.vigente_desde <= a.hoy
            AND (v.vigente_hasta IS NULL OR v.vigente_hasta >= a.hoy)
        )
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

-- Catálogo de permisos del módulo (la matriz vive en Permiso.ts).
INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
  ('servicios:registrar', 'servicios', 'Registrar pagos de servicios independientes'),
  ('servicios:leer', 'servicios', 'Consultar pagos de servicios independientes')
ON CONFLICT (codigo) DO UPDATE
SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;--> statement-breakpoint

INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, pm.id
FROM (VALUES
  ('ADMIN', 'servicios:registrar'),
  ('ADMIN', 'servicios:leer'),
  ('RRHH', 'servicios:registrar'),
  ('RRHH', 'servicios:leer'),
  ('FINANZAS', 'servicios:leer')
) AS asignado(perfil, permiso)
JOIN public.perfiles p ON p.codigo = asignado.perfil
JOIN public.permisos pm ON pm.codigo = asignado.permiso
ON CONFLICT DO NOTHING;--> statement-breakpoint
