-- TK-70 · UC-82/83 (RN-LAB-01 a RN-LAB-05, ADR 0027): establecimientos por
-- empresa y asignación laboral histórica por legajo (régimen, convenio
-- opcional, establecimiento opcional, fuente y validación registrados).
-- Sin asignación vigente el legajo sigue operable: solo se avisa (RN-LAB-03).

CREATE TABLE public.establecimientos (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES public.empresas("id") ON DELETE RESTRICT,
  "codigo" text NOT NULL,
  "nombre" text NOT NULL,
  "jurisdiccion" text,
  "activa" boolean NOT NULL DEFAULT true,
  "creado_en" timestamptz NOT NULL DEFAULT now(),
  "actualizado_en" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "establecimientos_codigo_no_vacio" CHECK (btrim("codigo") <> ''),
  CONSTRAINT "establecimientos_nombre_no_vacio" CHECK (btrim("nombre") <> ''),
  CONSTRAINT "establecimientos_jurisdiccion_no_vacia"
    CHECK ("jurisdiccion" IS NULL OR btrim("jurisdiccion") <> '')
);--> statement-breakpoint

CREATE UNIQUE INDEX establecimientos_empresa_codigo_unico
  ON public.establecimientos (empresa_id, codigo);--> statement-breakpoint

CREATE TABLE public.empleado_asignacion_laboral (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL REFERENCES public.empleados("id") ON DELETE CASCADE,
  "establecimiento_id" bigint REFERENCES public.establecimientos("id") ON DELETE RESTRICT,
  "regimen" text NOT NULL,
  "convenio" text,
  "fuente" text NOT NULL,
  "validado_por" text,
  "vigente_desde" date NOT NULL,
  "vigente_hasta" date,
  "motivo" text,
  CONSTRAINT "empleado_asignacion_laboral_regimen_no_vacio" CHECK (btrim("regimen") <> ''),
  CONSTRAINT "empleado_asignacion_laboral_fuente_no_vacia" CHECK (btrim("fuente") <> ''),
  CONSTRAINT "empleado_asignacion_laboral_rango_valido"
    CHECK ("vigente_hasta" IS NULL OR "vigente_hasta" >= "vigente_desde")
);--> statement-breakpoint

CREATE UNIQUE INDEX empleado_asignacion_laboral_unica_vigente
  ON public.empleado_asignacion_laboral (empleado_id) WHERE vigente_hasta IS NULL;--> statement-breakpoint

CREATE INDEX empleado_asignacion_laboral_empleado_idx
  ON public.empleado_asignacion_laboral (empleado_id);--> statement-breakpoint

CREATE INDEX empleado_asignacion_laboral_establecimiento_idx
  ON public.empleado_asignacion_laboral (establecimiento_id);--> statement-breakpoint

-- RN-LAB-04/05 (UC-83): alta de establecimiento de la empresa activa con
-- código único por empresa. RRHH valida jurisdicción y establecimientos.
CREATE FUNCTION private.guardar_establecimiento(
  codigo text, nombre text, jurisdiccion text
)
RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  nuevo_id bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF codigo IS NULL OR btrim(codigo) = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'LAB-CODIGO-REQUERIDO'::text;
    RETURN;
  END IF;
  IF nombre IS NULL OR btrim(nombre) = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'LAB-NOMBRE-REQUERIDO'::text;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO public.establecimientos (empresa_id, codigo, nombre, jurisdiccion)
    VALUES (private.empresa_activa_id(), btrim(codigo), btrim(nombre),
      NULLIF(btrim(jurisdiccion), ''))
    RETURNING establecimientos.id INTO nuevo_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN QUERY SELECT NULL::bigint, 'LAB-CODIGO-DUPLICADO'::text;
    RETURN;
  END;
  RETURN QUERY SELECT nuevo_id, NULL::text;
END;
$$;--> statement-breakpoint

-- RN-LAB-04 (UC-83): los establecimientos de la empresa activa, para quien
-- lee personal.
CREATE FUNCTION private.listar_establecimientos()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:leer' = ANY(actor.permisos)
  ) THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', e.id, 'codigo', e.codigo, 'nombre', e.nombre,
      'jurisdiccion', e.jurisdiccion, 'activa', e.activa
    ) ORDER BY e.codigo, e.id)
    FROM public.establecimientos e
    WHERE e.empresa_id = private.empresa_activa_id()
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint

-- RN-LAB-04 (UC-83): desactivar exige que no haya asignaciones vigentes.
CREATE FUNCTION private.desactivar_establecimiento(destino bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  actual record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  SELECT e.* INTO actual FROM public.establecimientos e
  WHERE e.id = destino AND e.empresa_id = private.empresa_activa_id()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LAB-NO-ENCONTRADO'; END IF;
  IF NOT actual.activa THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1 FROM public.empleado_asignacion_laboral al
    WHERE al.establecimiento_id = destino AND al.vigente_hasta IS NULL
  ) THEN RETURN 'LAB-ESTABLECIMIENTO-CON-ASIGNACIONES'; END IF;

  UPDATE public.establecimientos
  SET activa = false, actualizado_en = now()
  WHERE id = destino;
  RETURN NULL;
END;
$$;--> statement-breakpoint

-- RN-LAB-01/02 (UC-82): asignar el régimen laboral de un legajo. Guarda
-- régimen, convenio y establecimiento opcionales con fuente obligatoria y
-- vigencia; cierra la asignación abierta el día previo. Nunca reescribe
-- historia: una asignación nueva solo nace después del inicio de la anterior.
CREATE FUNCTION private.guardar_asignacion_laboral(
  objetivo bigint, establecimiento bigint, regimen text, convenio text,
  fuente text, validado_por text, inicio date, motivo_cambio text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empresa bigint;
  legajo record;
  anterior record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF regimen IS NULL OR btrim(regimen) = '' THEN RETURN 'LAB-REGIMEN-REQUERIDO'; END IF;
  IF fuente IS NULL OR btrim(fuente) = '' THEN RETURN 'LAB-FUENTE-REQUERIDA'; END IF;
  IF inicio IS NULL THEN RETURN 'EMP-VIGENCIA-SOLAPADA'; END IF;

  -- Todos los cambios de asignación del legajo se serializan sobre esta fila.
  SELECT e.* INTO legajo
  FROM public.empleados e
  WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
    AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE OF e;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;
  empresa := legajo.empresa_id;

  IF inicio < legajo.fecha_ingreso
     OR (legajo.fecha_egreso IS NOT NULL AND inicio > legajo.fecha_egreso) THEN
    RETURN 'EMP-VIGENCIA-SOLAPADA';
  END IF;

  IF establecimiento IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.establecimientos t
    WHERE t.id = establecimiento AND t.empresa_id = empresa AND t.activa
  ) THEN RETURN 'LAB-ESTABLECIMIENTO-NO-DISPONIBLE'; END IF;

  SELECT al.id, al.vigente_desde INTO anterior
  FROM public.empleado_asignacion_laboral al
  WHERE al.empleado_id = objetivo AND al.vigente_hasta IS NULL;
  IF FOUND AND inicio <= anterior.vigente_desde THEN
    RETURN 'EMP-VIGENCIA-SOLAPADA';
  END IF;

  BEGIN
    IF FOUND THEN
      UPDATE public.empleado_asignacion_laboral
      SET vigente_hasta = inicio - 1 WHERE id = anterior.id;
    END IF;
    INSERT INTO public.empleado_asignacion_laboral (
      empleado_id, establecimiento_id, regimen, convenio, fuente, validado_por,
      vigente_desde, motivo
    ) VALUES (
      objetivo, establecimiento, btrim(regimen), NULLIF(btrim(convenio), ''),
      btrim(fuente), NULLIF(btrim(validado_por), ''), inicio,
      NULLIF(btrim(motivo_cambio), '')
    );
  EXCEPTION
    WHEN exclusion_violation OR unique_violation THEN RETURN 'EMP-VIGENCIA-SOLAPADA';
  END;
  RETURN NULL;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.guardar_establecimiento(text, text, text),
  private.listar_establecimientos(),
  private.desactivar_establecimiento(bigint),
  private.guardar_asignacion_laboral(bigint, bigint, text, text, text, text, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_establecimiento(text, text, text),
  private.listar_establecimientos(),
  private.desactivar_establecimiento(bigint),
  private.guardar_asignacion_laboral(bigint, bigint, text, text, text, text, date, text)
  TO rrhh_app;--> statement-breakpoint

ALTER TABLE public.establecimientos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.empleado_asignacion_laboral ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

REVOKE ALL ON TABLE public.establecimientos,
  public.empleado_asignacion_laboral
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;--> statement-breakpoint

-- RN-LAB-05: establecimientos y asignaciones quedan auditados.
CREATE TRIGGER auditar_establecimientos
  AFTER INSERT OR UPDATE OR DELETE ON public.establecimientos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

CREATE TRIGGER auditar_empleado_asignacion_laboral
  AFTER INSERT OR UPDATE OR DELETE ON public.empleado_asignacion_laboral
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();--> statement-breakpoint

-- TK-70 · RN-LAB-03: el detalle del legajo suma el régimen laboral vigente
-- (null cuando no hay asignación vigente: la pantalla advierte, no bloquea).
-- Se recrea la función porque CREATE OR REPLACE no admite cambiar el retorno.
DROP FUNCTION IF EXISTS private.consultar_legajo(bigint);--> statement-breakpoint

CREATE FUNCTION private.consultar_legajo(objetivo bigint)
RETURNS TABLE (
  id bigint, legajo text, nombres text, apellido text, dni text,
  unidad text, categoria text, fecha_ingreso date, fecha_egreso date, telefono text,
  regimen_laboral text
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id, e.legajo, e.nombres, e.apellido, e.dni, u.nombre, c.nombre, e.fecha_ingreso, e.fecha_egreso, e.telefono,
    CASE WHEN al.id IS NULL THEN NULL
      ELSE al.regimen
        || CASE WHEN al.convenio IS NOT NULL THEN ' · ' || al.convenio ELSE '' END
        || CASE WHEN est.nombre IS NOT NULL THEN ' · ' || est.nombre ELSE '' END
    END AS regimen_laboral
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
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION private.consultar_legajo(bigint) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_legajo(bigint) TO rrhh_app;--> statement-breakpoint

-- TK-70 · UC-13: la historia del legajo suma la asignación laboral como un
-- evento más, con el mismo alcance que la categoría vigente en su inicio.
CREATE OR REPLACE FUNCTION private.historia_asignaciones_legajo(objetivo bigint, completa boolean)
RETURNS TABLE (id text, tipo text, nombre text, desde date, hasta date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  WITH autorizado AS MATERIALIZED (
    SELECT e.id, actor.unidades, actor.perfil = 'JEFE_UNIDAD' AND e.usuario_id IS DISTINCT FROM actor.id AS limitar
    FROM public.empleados e CROSS JOIN private.contexto_usuario() AS actor
    WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  ), historia AS (
    SELECT 'unidad-' || eu.id::text AS id, 'UNIDAD'::text AS tipo, unidad.nombre,
      eu.vigente_desde AS desde, eu.vigente_hasta AS hasta
    FROM autorizado a
    JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = a.id
    JOIN public.unidades_negocio unidad ON unidad.id = eu.unidad_negocio_id
    WHERE NOT a.limitar OR eu.unidad_negocio_id::text = ANY(a.unidades)

    UNION ALL

    SELECT 'categoria-' || ec.id::text, 'CATEGORIA'::text, categoria.nombre,
      ec.vigente_desde, ec.vigente_hasta
    FROM autorizado a
    JOIN public.empleado_categorias ec ON ec.empleado_id = a.id
    JOIN public.categorias categoria ON categoria.id = ec.categoria_id
    WHERE NOT a.limitar OR EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio eu
      WHERE eu.empleado_id = a.id AND eu.unidad_negocio_id::text = ANY(a.unidades)
        AND eu.vigente_desde <= ec.vigente_desde
        AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= ec.vigente_desde)
    )

    UNION ALL

    SELECT 'laboral-' || al.id::text, 'LABORAL'::text,
      al.regimen
        || CASE WHEN al.convenio IS NOT NULL THEN ' · ' || al.convenio ELSE '' END
        || CASE WHEN est.nombre IS NOT NULL THEN ' · ' || est.nombre ELSE '' END,
      al.vigente_desde, al.vigente_hasta
    FROM autorizado a
    JOIN public.empleado_asignacion_laboral al ON al.empleado_id = a.id
    LEFT JOIN public.establecimientos est ON est.id = al.establecimiento_id
    WHERE NOT a.limitar OR EXISTS (
      SELECT 1 FROM public.empleado_unidad_negocio eu
      WHERE eu.empleado_id = a.id AND eu.unidad_negocio_id::text = ANY(a.unidades)
        AND eu.vigente_desde <= al.vigente_desde
        AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= al.vigente_desde)
    )
  )
  SELECT h.id, h.tipo, h.nombre, h.desde, h.hasta
  FROM historia h
  WHERE completa OR h.desde <= (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  ORDER BY h.desde DESC, h.tipo, h.id
  LIMIT CASE WHEN completa THEN NULL ELSE 10 END
$$;--> statement-breakpoint
