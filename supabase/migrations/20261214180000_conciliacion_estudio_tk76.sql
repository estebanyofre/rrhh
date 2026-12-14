-- TK-76 · RN-CON-01 a 04 (UC-94/95/96, ADR 0032): conciliación con el estudio
-- contable. Exportación versionada por período con huella, importación
-- idempotente de resultados/constancias con diferencias y rectificativas
-- registradas sin sobrescribir la planilla pagada.

CREATE TABLE public.exportaciones_estudio (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES public.empresas("id") ON DELETE RESTRICT,
  "periodo_id" bigint NOT NULL REFERENCES public.periodos_liquidacion("id") ON DELETE RESTRICT,
  "version" integer NOT NULL,
  "huella" text NOT NULL,
  "resumen" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "generado_por" uuid REFERENCES public.usuarios("id"),
  "generado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "exportaciones_estudio_version_positiva" CHECK ("version" >= 1),
  CONSTRAINT "exportaciones_estudio_periodo_version_unica" UNIQUE ("periodo_id", "version")
);--> statement-breakpoint

CREATE TABLE public.importaciones_estudio (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES public.empresas("id") ON DELETE RESTRICT,
  "periodo_id" bigint NOT NULL REFERENCES public.periodos_liquidacion("id") ON DELETE RESTRICT,
  "archivo_huella" text NOT NULL,
  "filas" integer NOT NULL,
  "importado_por" uuid REFERENCES public.usuarios("id"),
  "importado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "importaciones_estudio_huella_unica" UNIQUE ("empresa_id", "archivo_huella")
);--> statement-breakpoint

CREATE TABLE public.resultados_importados (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "importacion_id" bigint NOT NULL REFERENCES public.importaciones_estudio("id") ON DELETE RESTRICT,
  "legajo" text NOT NULL,
  "neto_oficial" bigint NOT NULL,
  "aportes_oficial" bigint,
  "estado" text NOT NULL,
  "constancia_numero" text,
  "observacion" text,
  "diferencia" bigint NOT NULL,
  CONSTRAINT "resultados_importados_estado_valido"
    CHECK ("estado" IN ('OK', 'RECHAZADO', 'DIFERENCIA')),
  CONSTRAINT "resultados_importados_legajo_unico" UNIQUE ("importacion_id", "legajo")
);--> statement-breakpoint

CREATE TABLE public.rectificativas_conciliacion (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "resultado_id" bigint NOT NULL REFERENCES public.resultados_importados("id") ON DELETE RESTRICT,
  "importe" bigint NOT NULL,
  "motivo" text NOT NULL,
  "registrado_por" uuid REFERENCES public.usuarios("id"),
  "registrado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "rectificativas_importe_no_cero" CHECK ("importe" <> 0),
  CONSTRAINT "rectificativas_motivo_no_vacio" CHECK (btrim("motivo") <> '')
);--> statement-breakpoint

CREATE INDEX exportaciones_estudio_periodo_idx
  ON public.exportaciones_estudio (periodo_id, version DESC);--> statement-breakpoint

CREATE INDEX resultados_importados_importacion_idx
  ON public.resultados_importados (importacion_id);--> statement-breakpoint

-- RN-CON-01 (UC-94): datos del período para exportar/importar/conciliar.
CREATE FUNCTION private.datos_conciliacion(periodo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  per record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conciliacion:exportar' = ANY(actor.permisos) OR 'conciliacion:importar' = ANY(actor.permisos)) THEN
    RETURN NULL;
  END IF;

  SELECT pe.id, pe.anio, pe.mes, emp.cuit AS empresa_cuit
  INTO per
  FROM public.periodos_liquidacion pe
  JOIN public.empresas emp ON emp.id = pe.empresa_id
  WHERE pe.id = periodo AND pe.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'empresaCuit', per.empresa_cuit,
    'periodo', to_char(make_date(per.anio, per.mes, 1), 'YYYY-MM'),
    'anio', per.anio, 'mes', per.mes,
    'estadoPlanilla', (SELECT p.estado::text FROM public.planillas p WHERE p.periodo_id = per.id),
    'lineas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'legajo', l.legajo, 'empleado', l.nombre_completo, 'categoria', l.categoria_nombre,
        'porcentajeRd', round(l.porcentaje_rd)::integer, 'porcentajeMt', round(l.porcentaje_mt)::integer,
        'brutaCentavos', round(COALESCE(l.remuneracion_bruta, 0) * 100)::bigint,
        'faltasCentavos', round(COALESCE(l.descuento_faltas, 0) * 100)::bigint,
        'aportesCentavos', round(COALESCE(l.total_aportes, 0) * 100)::bigint,
        'ajustesCentavos', round(COALESCE(l.total_ajustes, 0) * 100)::bigint,
        'netoRdCentavos', round(COALESCE(l.neto_relacion_dependencia, 0) * 100)::bigint,
        'monotributoCentavos', round(COALESCE(l.monto_monotributo, 0) * 100)::bigint,
        'netoCentavos', round(COALESCE(l.neto_pagar, 0) * 100)::bigint
      ) ORDER BY l.legajo)
      FROM public.lineas_planilla l
      JOIN public.planillas p ON p.id = l.planilla_id
      WHERE p.periodo_id = per.id
    ), '[]'::jsonb)
  );
END;
$$;--> statement-breakpoint

-- RN-CON-01 (UC-94): registrar la versión exportada; mismo contenido, misma versión.
CREATE FUNCTION private.registrar_exportacion_estudio(periodo bigint, huella_in text, resumen_in jsonb)
RETURNS TABLE (version integer, repetida boolean, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  vigente record;
  nueva_version integer;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conciliacion:exportar' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::integer, false, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.periodos_liquidacion pe
    WHERE pe.id = periodo AND pe.empresa_id = private.empresa_activa_id()
  ) THEN
    RETURN QUERY SELECT NULL::integer, false, 'CON-PERIODO-NO-ENCONTRADO'::text;
    RETURN;
  END IF;

  SELECT e.version, e.huella INTO vigente
  FROM public.exportaciones_estudio e
  WHERE e.periodo_id = periodo
  ORDER BY e.version DESC
  LIMIT 1;
  IF FOUND AND vigente.huella = huella_in THEN
    RETURN QUERY SELECT vigente.version, true, NULL::text;
    RETURN;
  END IF;

  nueva_version := COALESCE((SELECT max(e.version) FROM public.exportaciones_estudio e
    WHERE e.periodo_id = periodo), 0) + 1;
  INSERT INTO public.exportaciones_estudio (empresa_id, periodo_id, version, huella, resumen, generado_por)
  VALUES (private.empresa_activa_id(), periodo, nueva_version, huella_in, COALESCE(resumen_in, '{}'::jsonb), actor.id);
  RETURN QUERY SELECT nueva_version, false, NULL::text;
END;
$$;--> statement-breakpoint

-- RN-CON-02 (UC-95): importar resultados una sola vez por huella de archivo;
-- un legajo desconocido rechaza el archivo completo sin registrar nada.
CREATE FUNCTION private.registrar_importacion_estudio(
  periodo bigint, huella_archivo text, resultados_in jsonb
)
RETURNS TABLE (id bigint, repetida boolean, filas integer, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empresa bigint;
  existente record;
  fila jsonb;
  linea record;
  neto_sistema bigint;
  cantidad integer;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conciliacion:importar' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, false, NULL::integer, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;

  SELECT pe.empresa_id INTO empresa
  FROM public.periodos_liquidacion pe
  WHERE pe.id = periodo AND pe.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::bigint, false, NULL::integer, 'CON-PERIODO-NO-ENCONTRADO'::text;
    RETURN;
  END IF;

  SELECT i.id, i.filas INTO existente
  FROM public.importaciones_estudio i
  WHERE i.empresa_id = empresa AND i.archivo_huella = huella_archivo;
  IF FOUND THEN
    RETURN QUERY SELECT existente.id, true, existente.filas, NULL::text;
    RETURN;
  END IF;

  cantidad := COALESCE(jsonb_array_length(resultados_in), 0);
  IF cantidad = 0 THEN
    RETURN QUERY SELECT NULL::bigint, false, NULL::integer, 'CON-SIN-RESULTADOS'::text;
    RETURN;
  END IF;

  FOR fila IN SELECT * FROM jsonb_array_elements(resultados_in) LOOP
    SELECT l.legajo INTO linea
    FROM public.lineas_planilla l
    JOIN public.planillas p ON p.id = l.planilla_id
    WHERE p.periodo_id = periodo AND l.legajo = fila->>'legajo';
    IF NOT FOUND THEN
      RETURN QUERY SELECT NULL::bigint, false, NULL::integer, 'CON-LEGAJO-DESCONOCIDO'::text;
      RETURN;
    END IF;
  END LOOP;

  INSERT INTO public.importaciones_estudio (empresa_id, periodo_id, archivo_huella, filas, importado_por)
  VALUES (empresa, periodo, huella_archivo, cantidad, actor.id)
  RETURNING importaciones_estudio.id INTO existente.id;

  FOR fila IN SELECT * FROM jsonb_array_elements(resultados_in) LOOP
    SELECT round(COALESCE(l.neto_pagar, 0) * 100)::bigint INTO neto_sistema
    FROM public.lineas_planilla l
    JOIN public.planillas p ON p.id = l.planilla_id
    WHERE p.periodo_id = periodo AND l.legajo = fila->>'legajo';
    INSERT INTO public.resultados_importados (
      importacion_id, legajo, neto_oficial, aportes_oficial, estado, constancia_numero, observacion, diferencia
    ) VALUES (
      existente.id, fila->>'legajo', (fila->>'netoOficialCentavos')::bigint,
      NULLIF(fila->>'aportesOficialCentavos', 'null')::bigint,
      fila->>'estado', NULLIF(fila->>'constanciaNumero', 'null'),
      NULLIF(fila->>'observacion', 'null'),
      (fila->>'netoOficialCentavos')::bigint - neto_sistema
    );
  END LOOP;

  RETURN QUERY SELECT existente.id, false, cantidad, NULL::text;
END;
$$;--> statement-breakpoint

-- RN-CON-03 (UC-96): resumen por línea del período contra el último resultado.
CREATE FUNCTION private.resumen_conciliacion(periodo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  per record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conciliacion:exportar' = ANY(actor.permisos) OR 'conciliacion:importar' = ANY(actor.permisos)) THEN
    RETURN NULL;
  END IF;

  SELECT pe.id, pe.anio, pe.mes, emp.cuit AS empresa_cuit
  INTO per
  FROM public.periodos_liquidacion pe
  JOIN public.empresas emp ON emp.id = pe.empresa_id
  WHERE pe.id = periodo AND pe.empresa_id = private.empresa_activa_id();
  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'anio', per.anio, 'mes', per.mes, 'empresaCuit', per.empresa_cuit,
    'estadoPlanilla', (SELECT p.estado::text FROM public.planillas p WHERE p.periodo_id = per.id),
    'ultimaExportacionVersion', (SELECT e.version FROM public.exportaciones_estudio e
      WHERE e.periodo_id = per.id ORDER BY e.version DESC LIMIT 1),
    'ultimaExportacionHuella', (SELECT e.huella FROM public.exportaciones_estudio e
      WHERE e.periodo_id = per.id ORDER BY e.version DESC LIMIT 1),
    'lineas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'legajo', l.legajo, 'empleado', l.nombre_completo,
        'netoCentavos', round(COALESCE(l.neto_pagar, 0) * 100)::bigint,
        'resultadoId', r.id, 'estadoResultado', r.estado,
        'netoOficialCentavos', r.neto_oficial, 'diferenciaCentavos', r.diferencia,
        'constanciaNumero', r.constancia_numero, 'observacion', r.observacion,
        'estadoConciliacion', CASE
          WHEN r.id IS NULL THEN 'SIN-RESULTADO'
          WHEN r.estado = 'RECHAZADO' THEN 'RECHAZADO'
          WHEN r.estado = 'OK' AND r.diferencia = 0 THEN 'CONCILIADO'
          ELSE 'DIFERENCIA' END,
        'rectificativas', COALESCE(rc.cantidad, 0)
      ) ORDER BY l.legajo)
      FROM public.lineas_planilla l
      JOIN public.planillas p ON p.id = l.planilla_id
      LEFT JOIN LATERAL (
        SELECT ri.* FROM public.resultados_importados ri
        JOIN public.importaciones_estudio im ON im.id = ri.importacion_id
        WHERE im.periodo_id = per.id AND ri.legajo = l.legajo
        ORDER BY im.id DESC LIMIT 1
      ) r ON true
      LEFT JOIN LATERAL (
        SELECT count(*)::integer AS cantidad FROM public.rectificativas_conciliacion rc2
        WHERE rc2.resultado_id = r.id
      ) rc ON true
      WHERE p.periodo_id = per.id
    ), '[]'::jsonb)
  );
END;
$$;--> statement-breakpoint

-- RN-CON-04 (UC-96): rectificativa sobre planilla pagada, sin tocarla.
CREATE FUNCTION private.registrar_rectificativa(resultado bigint, importe_in bigint, motivo_in text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  res record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('conciliacion:importar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF motivo_in IS NULL OR btrim(motivo_in) = '' THEN RETURN 'CON-MOTIVO-REQUERIDO'; END IF;
  IF importe_in IS NULL OR importe_in = 0 THEN RETURN 'CON-IMPORTE-INVALIDO'; END IF;

  SELECT ri.id, im.periodo_id AS periodo_id INTO res
  FROM public.resultados_importados ri
  JOIN public.importaciones_estudio im ON im.id = ri.importacion_id
  WHERE ri.id = resultado AND im.empresa_id = private.empresa_activa_id()
  FOR UPDATE OF ri;
  IF NOT FOUND THEN RETURN 'CON-RESULTADO-NO-ENCONTRADO'; END IF;
  IF (SELECT p.estado FROM public.planillas p WHERE p.periodo_id = res.periodo_id) <> 'PAGADA' THEN
    RETURN 'CON-RECTIFICATIVA-NO-PAGADA';
  END IF;

  INSERT INTO public.rectificativas_conciliacion (resultado_id, importe, motivo, registrado_por)
  VALUES (resultado, importe_in, btrim(motivo_in), actor.id);
  RETURN NULL;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.datos_conciliacion(bigint),
  private.registrar_exportacion_estudio(bigint, text, jsonb),
  private.registrar_importacion_estudio(bigint, text, jsonb),
  private.resumen_conciliacion(bigint),
  private.registrar_rectificativa(bigint, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.datos_conciliacion(bigint),
  private.registrar_exportacion_estudio(bigint, text, jsonb),
  private.registrar_importacion_estudio(bigint, text, jsonb),
  private.resumen_conciliacion(bigint),
  private.registrar_rectificativa(bigint, bigint, text)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.exportaciones_estudio ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.importaciones_estudio ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.resultados_importados ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.rectificativas_conciliacion ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.exportaciones_estudio, public.importaciones_estudio,
  public.resultados_importados, public.rectificativas_conciliacion
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

CREATE TRIGGER auditar_exportaciones_estudio
  AFTER INSERT OR UPDATE OR DELETE ON public.exportaciones_estudio
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_importaciones_estudio
  AFTER INSERT OR UPDATE OR DELETE ON public.importaciones_estudio
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_resultados_importados
  AFTER INSERT OR UPDATE OR DELETE ON public.resultados_importados
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_rectificativas_conciliacion
  AFTER INSERT OR UPDATE OR DELETE ON public.rectificativas_conciliacion
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- Catálogo de permisos del módulo (la matriz vive en Permiso.ts).
INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
  ('conciliacion:exportar', 'conciliacion', 'Exportar la liquidación para el estudio'),
  ('conciliacion:importar', 'conciliacion', 'Importar resultados y conciliar con el estudio')
ON CONFLICT (codigo) DO UPDATE
SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;--> statement-breakpoint

INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, pm.id
FROM (VALUES
  ('ADMIN', 'conciliacion:exportar'),
  ('ADMIN', 'conciliacion:importar'),
  ('RRHH', 'conciliacion:exportar'),
  ('RRHH', 'conciliacion:importar')
) AS asignado(perfil, permiso)
JOIN public.perfiles p ON p.codigo = asignado.perfil
JOIN public.permisos pm ON pm.codigo = asignado.permiso
ON CONFLICT DO NOTHING;--> statement-breakpoint
