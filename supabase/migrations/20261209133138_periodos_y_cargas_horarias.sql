CREATE TABLE "cargas_horarias" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cargas_horarias_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"periodo_id" bigint NOT NULL,
	"horas" numeric(8, 2) NOT NULL,
	"observaciones" text,
	"cargado_por" uuid,
	CONSTRAINT "cargas_horarias_no_negativas" CHECK ("cargas_horarias"."horas" >= 0 and "cargas_horarias"."horas" <> 'NaN'::numeric)
);
--> statement-breakpoint
CREATE TABLE "periodos_liquidacion" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "periodos_liquidacion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"anio" smallint NOT NULL,
	"mes" smallint NOT NULL,
	"fecha_desde" date NOT NULL,
	"fecha_hasta" date NOT NULL,
	CONSTRAINT "periodos_liquidacion_mes_valido" CHECK ("periodos_liquidacion"."mes" between 1 and 12),
	CONSTRAINT "periodos_liquidacion_desde_primer_dia" CHECK (extract(day from "periodos_liquidacion"."fecha_desde") = 1),
	CONSTRAINT "periodos_liquidacion_hasta_ultimo_dia" CHECK ("periodos_liquidacion"."fecha_hasta" = ("periodos_liquidacion"."fecha_desde" + interval '1 month' - interval '1 day')::date)
);
--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD CONSTRAINT "cargas_horarias_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD CONSTRAINT "cargas_horarias_periodo_id_periodos_liquidacion_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos_liquidacion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cargas_horarias" ADD CONSTRAINT "cargas_horarias_cargado_por_usuarios_id_fk" FOREIGN KEY ("cargado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periodos_liquidacion" ADD CONSTRAINT "periodos_liquidacion_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cargas_horarias_empleado_periodo" ON "cargas_horarias" USING btree ("empleado_id","periodo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "periodos_liquidacion_unico" ON "periodos_liquidacion" USING btree ("empresa_id","anio","mes");--> statement-breakpoint
ALTER TABLE public.periodos_liquidacion ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.cargas_horarias ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE public.periodos_liquidacion, public.cargas_horarias
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

-- UC-29: carga de horas con alcance de unidad; crea el período si falta.
CREATE FUNCTION private.cargar_horas(objetivo bigint, p_anio integer, p_mes integer, horas numeric, observaciones text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empresa bigint;
  periodo_destino bigint;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('horas:cargar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF horas IS NULL OR horas <> horas OR horas < 0 THEN RETURN 'LIQ-HORAS-INVALIDAS'; END IF;
  IF p_anio IS NULL OR p_anio < 1900 OR p_mes IS NULL OR p_mes < 1 OR p_mes > 12 THEN
    RETURN 'LIQ-PERIODO-INVALIDO';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.empleados WHERE id = objetivo) THEN
    RETURN 'EMP-NO-ENCONTRADO';
  END IF;

  IF actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u
    WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  ) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  IF actor.perfil NOT IN ('ADMIN', 'RRHH', 'JEFE_UNIDAD') THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  SELECT COALESCE(
    (SELECT c.empresa_id FROM public.empleado_categorias ec
     JOIN public.categorias c ON c.id = ec.categoria_id
     WHERE ec.empleado_id = objetivo AND ec.vigente_desde <= hoy
       AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= hoy) LIMIT 1),
    (SELECT u2.empresa_id FROM public.empleado_unidad_negocio eu
     JOIN public.unidades_negocio u2 ON u2.id = eu.unidad_negocio_id
     WHERE eu.empleado_id = objetivo AND eu.vigente_desde <= hoy
       AND (eu.vigente_hasta IS NULL OR eu.vigente_hasta >= hoy) LIMIT 1),
    (SELECT e.id FROM public.empresas e LIMIT 1)
  ) INTO empresa;
  IF empresa IS NULL THEN RETURN 'LIQ-EMPRESA-INVALIDA'; END IF;

  INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
  VALUES (empresa, p_anio::smallint, p_mes::smallint, make_date(p_anio, p_mes, 1),
          (make_date(p_anio, p_mes, 1) + interval '1 month' - interval '1 day')::date)
  ON CONFLICT (empresa_id, anio, mes) DO NOTHING;

  SELECT p.id INTO periodo_destino FROM public.periodos_liquidacion p
  WHERE p.empresa_id = empresa AND p.anio = p_anio AND p.mes = p_mes;

  INSERT INTO public.cargas_horarias (empleado_id, periodo_id, horas, observaciones, cargado_por)
  VALUES (objetivo, periodo_destino, horas, NULLIF(btrim(coalesce(observaciones, '')), ''), actor.id)
  ON CONFLICT (empleado_id, periodo_id) DO UPDATE
  SET horas = EXCLUDED.horas, observaciones = EXCLUDED.observaciones, cargado_por = EXCLUDED.cargado_por;
  RETURN NULL;
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cargar_horas(bigint, integer, integer, numeric, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.cargar_horas(bigint, integer, integer, numeric, text) TO rrhh_app;

CREATE FUNCTION private.horarios_del_periodo(p_anio integer, p_mes integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  referencia date;
  hoy date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('horas:cargar' = ANY(actor.permisos)) THEN
    RETURN '[]'::jsonb;
  END IF;
  IF p_anio IS NULL OR p_anio < 1900 OR p_mes IS NULL OR p_mes < 1 OR p_mes > 12 THEN RETURN '[]'::jsonb; END IF;
  referencia := (make_date(p_anio, p_mes, 1) + interval '1 month' - interval '1 day')::date;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'empleadoId', e.id, 'legajo', e.legajo, 'apellido', e.apellido, 'nombres', e.nombres,
      'categoria', COALESCE(c.nombre, ''),
      'horas', ch.horas, 'observaciones', ch.observaciones
    ) ORDER BY e.apellido, e.nombres, e.id)
    FROM public.empleados e
    JOIN public.empleado_categorias ec ON ec.empleado_id = e.id
      AND ec.vigente_desde <= referencia AND (ec.vigente_hasta IS NULL OR ec.vigente_hasta >= referencia)
    JOIN public.categorias c ON c.id = ec.categoria_id AND c.modalidad = 'HORARIA'
    LEFT JOIN public.periodos_liquidacion p
      ON p.anio = p_anio AND p.mes = p_mes
    LEFT JOIN public.cargas_horarias ch ON ch.empleado_id = e.id AND ch.periodo_id = p.id
    WHERE CASE actor.perfil
      WHEN 'JEFE_UNIDAD' THEN EXISTS (
        SELECT 1 FROM public.empleado_unidad_negocio u
        WHERE u.empleado_id = e.id AND u.unidad_negocio_id::text = ANY(actor.unidades)
          AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy))
      ELSE actor.perfil IN ('ADMIN', 'RRHH')
    END
  ), '[]'::jsonb);
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.horarios_del_periodo(integer, integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.horarios_del_periodo(integer, integer) TO rrhh_app;