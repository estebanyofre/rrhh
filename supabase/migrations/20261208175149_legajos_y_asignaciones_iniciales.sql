CREATE SEQUENCE "public"."empleados_legajo_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "empleado_categorias" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_categorias_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	"motivo" text,
	"categoria_id" bigint NOT NULL,
	CONSTRAINT "empleado_categorias_rango_valido" CHECK ("empleado_categorias"."vigente_hasta" >= "empleado_categorias"."vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "empleado_unidad_negocio" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleado_unidad_negocio_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empleado_id" bigint NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	"motivo" text,
	"unidad_negocio_id" bigint NOT NULL,
	CONSTRAINT "empleado_unidad_negocio_rango_valido" CHECK ("empleado_unidad_negocio"."vigente_hasta" >= "empleado_unidad_negocio"."vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "empleados" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleados_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"legajo" text DEFAULT nextval('public.empleados_legajo_seq')::text NOT NULL,
	"apellido" text NOT NULL,
	"nombres" text NOT NULL,
	"dni" text NOT NULL,
	"cuil" text,
	"cuit" text,
	"fecha_nacimiento" date,
	"calle" text,
	"numero" text,
	"piso_departamento" text,
	"localidad" text,
	"provincia" text,
	"codigo_postal" text,
	"telefono" text,
	"email" text,
	"banco" text,
	"cbu" text,
	"alias_bancario" text,
	"fecha_ingreso" date NOT NULL,
	"fecha_egreso" date,
	"forma_pago_default_id" bigint NOT NULL,
	"usuario_id" uuid,
	"observaciones" text,
	CONSTRAINT "empleados_dni_formato" CHECK ("empleados"."dni" ~ '^[0-9]{8}$'),
	CONSTRAINT "empleados_cuil_formato" CHECK ("empleados"."cuil" ~ '^[0-9]{11}$'),
	CONSTRAINT "empleados_cuit_formato" CHECK ("empleados"."cuit" ~ '^[0-9]{11}$'),
	CONSTRAINT "empleados_cbu_formato" CHECK ("empleados"."cbu" ~ '^[0-9]{22}$'),
	CONSTRAINT "empleados_fecha_egreso_valida" CHECK ("empleados"."fecha_egreso" > "empleados"."fecha_ingreso")
);
--> statement-breakpoint
ALTER TABLE "empleado_categorias" ADD CONSTRAINT "empleado_categorias_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_categorias" ADD CONSTRAINT "empleado_categorias_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_unidad_negocio" ADD CONSTRAINT "empleado_unidad_negocio_empleado_id_empleados_id_fk" FOREIGN KEY ("empleado_id") REFERENCES "public"."empleados"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleado_unidad_negocio" ADD CONSTRAINT "empleado_unidad_negocio_unidad_negocio_id_unidades_negocio_id_fk" FOREIGN KEY ("unidad_negocio_id") REFERENCES "public"."unidades_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_forma_pago_default_id_formas_pago_id_fk" FOREIGN KEY ("forma_pago_default_id") REFERENCES "public"."formas_pago"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "empleado_categorias_unica_vigente" ON "empleado_categorias" USING btree ("empleado_id") WHERE "empleado_categorias"."vigente_hasta" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "empleado_unidad_negocio_unica_vigente" ON "empleado_unidad_negocio" USING btree ("empleado_id") WHERE "empleado_unidad_negocio"."vigente_hasta" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "empleados_legajo_unico" ON "empleados" USING btree ("legajo");--> statement-breakpoint
CREATE UNIQUE INDEX "empleados_dni_unico" ON "empleados" USING btree ("dni");--> statement-breakpoint
CREATE UNIQUE INDEX "empleados_cuil_unico" ON "empleados" USING btree ("cuil");--> statement-breakpoint
CREATE UNIQUE INDEX "empleados_cuit_unico" ON "empleados" USING btree ("cuit");--> statement-breakpoint
CREATE UNIQUE INDEX "empleados_usuario_unico" ON "empleados" USING btree ("usuario_id");
ALTER TABLE public.empleados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empleado_unidad_negocio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empleado_categorias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.empleados, public.empleado_unidad_negocio, public.empleado_categorias
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
REVOKE ALL ON SEQUENCE public.empleados_id_seq, public.empleados_legajo_seq,
  public.empleado_unidad_negocio_id_seq, public.empleado_categorias_id_seq
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

ALTER TABLE public.empleado_unidad_negocio ADD CONSTRAINT empleado_unidad_negocio_sin_solape
  EXCLUDE USING gist (empleado_id WITH =, daterange(vigente_desde, vigente_hasta, '[]') WITH &&);
ALTER TABLE public.empleado_categorias ADD CONSTRAINT empleado_categorias_sin_solape
  EXCLUDE USING gist (empleado_id WITH =, daterange(vigente_desde, vigente_hasta, '[]') WITH &&);

CREATE FUNCTION private.registrar_empleado(
  empresa bigint, unidad bigint, categoria bigint, forma_pago bigint,
  documento text, nombres_legajo text, apellido_legajo text, ingreso date
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  legajo_id bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT (unidad::text = ANY(actor.unidades)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;

  PERFORM 1 FROM public.unidades_negocio u WHERE u.id = unidad AND u.empresa_id = empresa AND u.activa FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Unidad de negocio no disponible'; END IF;
  PERFORM 1 FROM public.formas_pago f WHERE f.id = forma_pago AND f.empresa_id = empresa AND f.activo FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Forma de pago no disponible'; END IF;

  INSERT INTO public.empleados AS e (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
  VALUES (documento, nombres_legajo, apellido_legajo, ingreso, forma_pago)
  ON CONFLICT (dni) DO NOTHING
  RETURNING e.id INTO legajo_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::bigint, 'EMP-DNI-DUPLICADO'::text;
    RETURN;
  END IF;

  INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
  VALUES (legajo_id, unidad, ingreso);
  -- La categoría también debe estar activa y pertenecer a la misma empresa.
  PERFORM 1 FROM public.categorias c WHERE c.id = categoria AND c.empresa_id = empresa AND c.activa FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Categoría no disponible'; END IF;
  INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
  VALUES (legajo_id, categoria, ingreso);
  RETURN QUERY SELECT legajo_id, NULL::text;
END;
$$;

REVOKE ALL ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date)
  TO rrhh_app;
