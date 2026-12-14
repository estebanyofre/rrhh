-- TK-74 · RN-REC-01 a 05 (UC-38/90/91, ADR 0030): recibo emitido y versionado
-- desde la línea pagada (snapshot JSON + hash), con contenido validado del
-- art. 138 y evidencia de entrega. La planilla pagada nunca se toca.

CREATE TABLE public.recibos_emitidos (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES public.empresas("id") ON DELETE RESTRICT,
  "linea_planilla_id" bigint NOT NULL REFERENCES public.lineas_planilla("id") ON DELETE RESTRICT,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE RESTRICT,
  "version" integer NOT NULL,
  "contenido" jsonb NOT NULL,
  "huella" text NOT NULL,
  "emitido_por" uuid REFERENCES public.usuarios("id"),
  "emitido_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "recibos_emitidos_version_positiva" CHECK ("version" >= 1),
  CONSTRAINT "recibos_emitidos_linea_version_unica" UNIQUE ("linea_planilla_id", "version")
);--> statement-breakpoint

CREATE TABLE public.recibos_entregas (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "recibo_id" bigint NOT NULL REFERENCES public.recibos_emitidos("id") ON DELETE RESTRICT,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE RESTRICT,
  "medio" text NOT NULL,
  "firma_modalidad" text NOT NULL,
  "incidencia" text,
  "entregada_a" uuid REFERENCES public.usuarios("id"),
  "registrada_por" uuid REFERENCES public.usuarios("id"),
  "registrada_en" timestamptz NOT NULL DEFAULT now(),
  "leida_en" timestamptz,
  CONSTRAINT "recibos_entregas_medio_valido" CHECK ("medio" IN ('WEB', 'CORREO', 'PAPEL')),
  CONSTRAINT "recibos_entregas_firma_valida"
    CHECK ("firma_modalidad" IN ('SIN_FIRMA', 'LECTURA_WEB', 'ESCRITA')),
  CONSTRAINT "recibos_entregas_unica_por_medio"
    UNIQUE ("recibo_id", "empleado_id", "medio")
);--> statement-breakpoint

CREATE INDEX recibos_emitidos_linea_idx
  ON public.recibos_emitidos (linea_planilla_id, version DESC);--> statement-breakpoint

CREATE INDEX recibos_entregas_recibo_idx
  ON public.recibos_entregas (recibo_id);--> statement-breakpoint

-- RN-REC-04: el exempleado (legajo con egreso) conserva el acceso acotado a
-- sus líneas pagadas aunque su membresía ya no esté activa.
CREATE OR REPLACE FUNCTION private.legajo_para_recibos()
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT e.id
  FROM private.contexto_usuario() a
  JOIN public.empleados e ON e.usuario_id = a.id
  WHERE a.usuario_activo AND (
    (
      a.perfil_activo AND (
        'planilla:leer' = ANY(a.permisos) OR EXISTS (
          SELECT 1 FROM public.perfiles f
          JOIN public.perfil_permisos fp ON fp.perfil_id = f.id
          JOIN public.permisos permiso ON permiso.id = fp.permiso_id
          WHERE f.codigo = 'EMPLEADO' AND f.activo AND permiso.codigo = 'planilla:leer'
        )
      )
    )
    OR (
      e.fecha_egreso IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.empresa_usuarios m
        JOIN public.perfiles p ON p.id = m.perfil_id AND p.codigo = 'EMPLEADO'
        WHERE m.usuario_id = a.id
      )
    )
  );
$$;--> statement-breakpoint

-- RN-REC-01/02 (UC-90): emitir el recibo de una línea pagada. Congela el
-- contenido completo (snapshot) con su huella; reemitir sin cambios
-- devuelve la versión vigente (repetida) y con cambios crea la siguiente.
CREATE FUNCTION private.emitir_recibo(linea bigint)
RETURNS TABLE (id bigint, version integer, huella text, repetida boolean, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  lin record;
  contenido jsonb;
  huella_nueva text;
  vigente record;
  nueva_version integer;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('recibos:emitir' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, NULL::integer, NULL::text, false, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;

  SELECT l.id, l.planilla_id, l.empleado_id, l.nombre_completo, l.legajo, l.categoria_nombre, l.cuit_cuil AS linea_cuit_cuil,
    l.remuneracion_bruta, l.descuento_faltas, l.total_aportes, l.total_ajustes,
    l.neto_relacion_dependencia, l.monto_monotributo, l.neto_pagar,
    p.estado AS planilla_estado, p.pagada_en, pe.anio, pe.mes,
    e.cuit_cuil, e.fecha_ingreso, e.empresa_id,
    emp.nombre AS empresa_nombre, emp.razon_social, emp.cuit AS empresa_cuit
  INTO lin
  FROM public.lineas_planilla l
  JOIN public.planillas p ON p.id = l.planilla_id
  JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
  JOIN public.empleados e ON e.id = l.empleado_id
  JOIN public.empresas emp ON emp.id = e.empresa_id
  WHERE l.id = linea AND e.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::bigint, NULL::integer, NULL::text, false, 'REC-NO-ENCONTRADO'::text;
    RETURN;
  END IF;
  IF lin.planilla_estado <> 'PAGADA' THEN
    RETURN QUERY SELECT NULL::bigint, NULL::integer, NULL::text, false, 'REC-LINEA-NO-PAGADA'::text;
    RETURN;
  END IF;

  -- RN-REC-01 (art. 138): contenido obligatorio completo o no se emite.
  IF NULLIF(btrim(COALESCE(lin.razon_social, lin.empresa_nombre, '')), '') IS NULL
     OR lin.empresa_cuit IS NULL OR lin.empresa_cuit !~ '^[0-9]{11}$'
     OR COALESCE(lin.linea_cuit_cuil, lin.cuit_cuil) IS NULL
     OR COALESCE(lin.linea_cuit_cuil, lin.cuit_cuil) !~ '^[0-9]{11}$'
     OR NULLIF(btrim(COALESCE(lin.categoria_nombre, '')), '') IS NULL
     OR lin.neto_pagar IS NULL OR lin.pagada_en IS NULL THEN
    RETURN QUERY SELECT NULL::bigint, NULL::integer, NULL::text, false, 'REC-CONTENIDO-INCOMPLETO'::text;
    RETURN;
  END IF;

  contenido := jsonb_build_object(
    'id', lin.id, 'anio', lin.anio, 'mes', lin.mes, 'pagadaEn', lin.pagada_en,
    'empleado', lin.nombre_completo, 'legajo', lin.legajo, 'categoria', lin.categoria_nombre,
    'empleador', COALESCE(NULLIF(btrim(lin.razon_social), ''), lin.empresa_nombre),
    'empleadorCuit', lin.empresa_cuit,
    'trabajadorCuit', COALESCE(lin.linea_cuit_cuil, lin.cuit_cuil),
    'fechaIngreso', lin.fecha_ingreso,
    'bruta', lin.remuneracion_bruta, 'faltas', lin.descuento_faltas, 'aportes', lin.total_aportes,
    'ajustes', lin.total_ajustes, 'netoRd', lin.neto_relacion_dependencia,
    'monotributo', lin.monto_monotributo, 'neto', lin.neto_pagar,
    'conceptos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'tipo', d.tipo, 'descripcion', d.descripcion, 'importe', d.importe,
        'etapa', d.etapa, 'forma', d.forma
      ) ORDER BY d.orden, d.id)
      FROM public.lineas_conceptos d
      WHERE d.linea_planilla_id = lin.id AND d.tipo <> 'CONTRIBUCION'
    ), '[]'::jsonb)
  );
  huella_nueva := encode(sha256(convert_to(contenido::text, 'UTF8')), 'hex');

  SELECT r.id, r.version, r.huella INTO vigente
  FROM public.recibos_emitidos r
  WHERE r.linea_planilla_id = lin.id
  ORDER BY r.version DESC
  LIMIT 1;
  IF FOUND AND vigente.huella = huella_nueva THEN
    RETURN QUERY SELECT vigente.id, vigente.version, vigente.huella, true, NULL::text;
    RETURN;
  END IF;

  nueva_version := COALESCE((SELECT max(r.version) FROM public.recibos_emitidos r
    WHERE r.linea_planilla_id = lin.id), 0) + 1;
  INSERT INTO public.recibos_emitidos (
    empresa_id, linea_planilla_id, empleado_id, version, contenido, huella, emitido_por
  ) VALUES (
    lin.empresa_id, lin.id, lin.empleado_id, nueva_version, contenido, huella_nueva, actor.id
  )
  RETURNING recibos_emitidos.id INTO vigente.id;
  RETURN QUERY SELECT vigente.id, nueva_version, huella_nueva, false, NULL::text;
END;
$$;--> statement-breakpoint

-- UC-90: líneas pagadas de la empresa con su estado de emisión y entregas.
CREATE FUNCTION private.listar_lineas_emitibles(anio_in integer, mes_in integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'recibos:emitir' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'lineaId', l.id, 'legajo', l.legajo, 'empleado', l.nombre_completo,
      'anio', pe.anio, 'mes', pe.mes, 'pagadaEn', p.pagada_en, 'neto', l.neto_pagar,
      'reciboId', em.recibo_id, 'version', em.version, 'huella', em.huella,
      'entregas', COALESCE(en.cantidad, 0)
    ) ORDER BY pe.anio DESC, pe.mes DESC, l.legajo)
    FROM public.lineas_planilla l
    JOIN public.planillas p ON p.id = l.planilla_id AND p.estado = 'PAGADA'
    JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
    JOIN public.empleados e ON e.id = l.empleado_id AND e.empresa_id = private.empresa_activa_id()
    LEFT JOIN LATERAL (
      SELECT r.id AS recibo_id, r.version, r.huella FROM public.recibos_emitidos r
      WHERE r.linea_planilla_id = l.id ORDER BY r.version DESC LIMIT 1
    ) em ON true
    LEFT JOIN LATERAL (
      SELECT count(*)::integer AS cantidad FROM public.recibos_entregas en
      JOIN public.recibos_emitidos r2 ON r2.id = en.recibo_id
      WHERE r2.linea_planilla_id = l.id
    ) en ON true
    WHERE (anio_in IS NULL OR pe.anio = anio_in)
      AND (mes_in IS NULL OR pe.mes = mes_in)
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-REC-03 (UC-91): entrega manual por correo o papel. Idempotente por
-- medio: un reintento no duplica la evidencia.
CREATE FUNCTION private.registrar_entrega_manual(
  recibo bigint, medio_in text, firma_in text, incidencia_in text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  em record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('recibos:emitir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF medio_in NOT IN ('CORREO', 'PAPEL') THEN RETURN 'REC-MEDIO-INVALIDO'; END IF;
  IF firma_in NOT IN ('SIN_FIRMA', 'ESCRITA') THEN RETURN 'REC-FIRMA-INVALIDA'; END IF;

  SELECT r.* INTO em FROM public.recibos_emitidos r
  WHERE r.id = recibo AND r.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'REC-NO-ENCONTRADO'; END IF;

  INSERT INTO public.recibos_entregas (
    recibo_id, empleado_id, medio, firma_modalidad, incidencia, registrada_por, leida_en
  ) VALUES (
    recibo, em.empleado_id, medio_in, firma_in,
    NULLIF(btrim(coalesce(incidencia_in, '')), ''), actor.id,
    CASE WHEN firma_in = 'ESCRITA' THEN now() ELSE NULL END
  )
  ON CONFLICT (recibo_id, empleado_id, medio) DO NOTHING;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-REC-03 (UC-91): la descarga web del propio recibo emite registra la
-- entrega con lectura una sola vez. Devuelve true si la evidencia quedó.
CREATE FUNCTION private.registrar_entrega_web(linea bigint)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  legajo_id bigint := private.legajo_para_recibos();
  em record;
BEGIN
  IF legajo_id IS NULL THEN RETURN false; END IF;

  SELECT r.* INTO em FROM public.recibos_emitidos r
  WHERE r.linea_planilla_id = linea AND r.empleado_id = legajo_id
  ORDER BY r.version DESC
  LIMIT 1;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.recibos_entregas (
    recibo_id, empleado_id, medio, firma_modalidad, entregada_a, registrada_por, leida_en
  ) VALUES (
    em.id, legajo_id, 'WEB', 'LECTURA_WEB',
    (SELECT e.usuario_id FROM public.empleados e WHERE e.id = legajo_id),
    (SELECT a.id FROM private.contexto_usuario() a), now()
  )
  ON CONFLICT (recibo_id, empleado_id, medio) DO NOTHING;
  RETURN true;
END;
$$;--> statement-breakpoint

-- UC-38 (TK-74): la lista del empleado suma empleador, CUITs, fecha de
-- ingreso y el estado de emisión/entrega de su versión vigente.
CREATE FUNCTION private.mis_recibos(linea_in bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  legajo bigint := private.legajo_para_recibos();
BEGIN
  IF legajo IS NULL THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', l.id, 'anio', pe.anio, 'mes', pe.mes, 'pagadaEn', p.pagada_en,
      'empleado', l.nombre_completo, 'legajo', l.legajo, 'categoria', l.categoria_nombre,
      'empleador', COALESCE(em.contenido->>'empleador', NULLIF(btrim(emp.razon_social), ''), emp.nombre),
      'empleadorCuit', COALESCE(em.contenido->>'empleadorCuit', emp.cuit),
      'trabajadorCuit', COALESCE(em.contenido->>'trabajadorCuit', e.cuit_cuil),
      'fechaIngreso', COALESCE(em.contenido->>'fechaIngreso', e.fecha_ingreso::text),
      'bruta', l.remuneracion_bruta, 'faltas', l.descuento_faltas, 'aportes', l.total_aportes,
      'ajustes', l.total_ajustes, 'netoRd', l.neto_relacion_dependencia,
      'monotributo', l.monto_monotributo, 'neto', l.neto_pagar,
      'emitidoVersion', em.version, 'huella', em.huella, 'entregadoEn', en.entregado_en,
      'conceptos', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', d.id, 'tipo', d.tipo, 'descripcion', d.descripcion, 'importe', d.importe,
          'etapa', d.etapa, 'forma', d.forma
        ) ORDER BY d.orden, d.id)
        FROM public.lineas_conceptos d
        WHERE d.linea_planilla_id = l.id AND d.tipo <> 'CONTRIBUCION'
      ), '[]'::jsonb)
    ) ORDER BY pe.anio DESC, pe.mes DESC)
    FROM private.mis_lineas_pagadas() propia
    JOIN public.lineas_planilla l ON l.id = propia.linea_id
    JOIN public.planillas p ON p.id = l.planilla_id
    JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
    JOIN public.empleados e ON e.id = l.empleado_id
    JOIN public.empresas emp ON emp.id = e.empresa_id
    LEFT JOIN LATERAL (
      SELECT r.version, r.huella, r.id AS recibo_id, r.contenido FROM public.recibos_emitidos r
      WHERE r.linea_planilla_id = l.id ORDER BY r.version DESC LIMIT 1
    ) em ON true
    LEFT JOIN LATERAL (
      SELECT min(en.registrada_en) AS entregado_en FROM public.recibos_entregas en
      WHERE en.recibo_id = em.recibo_id AND en.empleado_id = l.empleado_id
    ) en ON true
    WHERE linea_in IS NULL OR l.id = linea_in
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.emitir_recibo(bigint),
  private.listar_lineas_emitibles(integer, integer),
  private.registrar_entrega_manual(bigint, text, text, text),
  private.registrar_entrega_web(bigint),
  private.mis_recibos(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.emitir_recibo(bigint),
  private.listar_lineas_emitibles(integer, integer),
  private.registrar_entrega_manual(bigint, text, text, text),
  private.registrar_entrega_web(bigint),
  private.mis_recibos(bigint)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.recibos_emitidos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.recibos_entregas ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.recibos_emitidos, public.recibos_entregas
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

CREATE TRIGGER auditar_recibos_emitidos
  AFTER INSERT OR UPDATE OR DELETE ON public.recibos_emitidos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_recibos_entregas
  AFTER INSERT OR UPDATE OR DELETE ON public.recibos_entregas
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- Catálogo de permisos del módulo (la matriz vive en Permiso.ts).
INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
  ('recibos:emitir', 'recibos', 'Emitir recibos y registrar entregas')
ON CONFLICT (codigo) DO UPDATE
SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;--> statement-breakpoint

INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, pm.id
FROM (VALUES
  ('ADMIN', 'recibos:emitir'),
  ('RRHH', 'recibos:emitir')
) AS asignado(perfil, permiso)
JOIN public.perfiles p ON p.codigo = asignado.perfil
JOIN public.permisos pm ON pm.codigo = asignado.permiso
ON CONFLICT DO NOTHING;--> statement-breakpoint
