CREATE TABLE "formas_pago" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "formas_pago_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"empresa_id" bigint NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"porcentaje_rd" numeric(5, 2) NOT NULL,
	"porcentaje_mt" numeric(5, 2) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "formas_pago_porcentajes_validos" CHECK (
    "formas_pago"."porcentaje_rd" between 0 and 100 and "formas_pago"."porcentaje_mt" between 0 and 100
    and "formas_pago"."porcentaje_rd" + "formas_pago"."porcentaje_mt" = 100
  )
);
--> statement-breakpoint
ALTER TABLE "formas_pago" ADD CONSTRAINT "formas_pago_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "formas_pago_empresa_codigo_unico" ON "formas_pago" USING btree ("empresa_id","codigo");
ALTER TABLE public.formas_pago ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.formas_pago FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.formas_pago_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.formas_pago TO rrhh_app;

CREATE POLICY formas_pago_lectura ON public.formas_pago FOR SELECT TO rrhh_app
  USING ((SELECT private.usuario_activo()));

CREATE FUNCTION private.cargar_formas_pago_iniciales(empresa bigint)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.formas_pago (empresa_id, codigo, nombre, porcentaje_rd, porcentaje_mt)
  VALUES
    (empresa, 'DEPENDENCIA_100', 'Relación de dependencia', 100, 0),
    (empresa, 'MIXTO_50_50', 'Mixta 50/50', 50, 50),
    (empresa, 'MONOTRIBUTO_100', 'Monotributo', 0, 100)
  ON CONFLICT (empresa_id, codigo) DO NOTHING
$$;

CREATE FUNCTION private.inicializar_formas_pago_empresa()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM private.cargar_formas_pago_iniciales(NEW.id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.cargar_formas_pago_iniciales(bigint), private.inicializar_formas_pago_empresa()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE TRIGGER inicializar_formas_pago
AFTER INSERT ON public.empresas
FOR EACH ROW EXECUTE FUNCTION private.inicializar_formas_pago_empresa();

SELECT private.cargar_formas_pago_iniciales(id) FROM public.empresas;
