-- TK-19 · Entregas, equipos, depósitos y renovaciones: tablas, restricciones
-- y RLS base (UC-47 a UC-52, RN-EQU-01 a RN-EQU-12). Las funciones de
-- escritura transaccionales están en la migración siguiente.

CREATE TYPE "public"."articulo_unidad_medida" AS ENUM('UNIDADES', 'PARES');
CREATE TYPE "public"."articulo_seguimiento" AS ENUM('CANTIDAD', 'UNIDAD');
CREATE TYPE "public"."equipo_estado" AS ENUM('DISPONIBLE', 'ASIGNADO', 'NO_APTO', 'BAJA');
CREATE TYPE "public"."entrega_tipo" AS ENUM('INICIAL', 'RENOVACION_PROGRAMADA', 'REEMPLAZO_ANTICIPADO');
CREATE TYPE "public"."stock_movimiento_tipo" AS ENUM('INGRESO', 'AJUSTE', 'TRASLADO_SALIDA', 'TRASLADO_ENTRADA', 'ENTREGA', 'DEVOLUCION');
CREATE TYPE "public"."devolucion_estado" AS ENUM('APTA', 'DANADA', 'PERDIDA_ROBO');

CREATE TABLE "public"."depositos" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES "public"."empresas"("id") ON DELETE restrict,
  "codigo" text NOT NULL,
  "nombre" text NOT NULL,
  "activo" boolean NOT NULL DEFAULT true,
  CONSTRAINT "depositos_codigo_no_vacio" CHECK (btrim("codigo") <> ''),
  CONSTRAINT "depositos_nombre_no_vacio" CHECK (btrim("nombre") <> ''),
  CONSTRAINT "depositos_empresa_codigo_unico" UNIQUE ("empresa_id", "codigo")
);

CREATE TABLE "public"."articulos" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES "public"."empresas"("id") ON DELETE restrict,
  "codigo" text NOT NULL,
  "nombre" text NOT NULL,
  "unidad_medida" "articulo_unidad_medida" NOT NULL,
  "seguimiento" "articulo_seguimiento" NOT NULL,
  "requiere_devolucion" boolean NOT NULL DEFAULT false,
  "renovacion_meses" integer,
  "activo" boolean NOT NULL DEFAULT true,
  CONSTRAINT "articulos_codigo_no_vacio" CHECK (btrim("codigo") <> ''),
  CONSTRAINT "articulos_nombre_no_vacio" CHECK (btrim("nombre") <> ''),
  CONSTRAINT "articulos_renovacion_valida" CHECK ("renovacion_meses" IS NULL OR "renovacion_meses" BETWEEN 1 AND 120),
  CONSTRAINT "articulos_empresa_codigo_unico" UNIQUE ("empresa_id", "codigo")
);

CREATE TABLE "public"."articulo_variantes" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "articulo_id" bigint NOT NULL REFERENCES "public"."articulos"("id") ON DELETE cascade,
  "codigo" text NOT NULL,
  "activo" boolean NOT NULL DEFAULT true,
  CONSTRAINT "articulo_variantes_codigo_no_vacio" CHECK (btrim("codigo") <> ''),
  CONSTRAINT "articulo_variantes_articulo_codigo_unico" UNIQUE ("articulo_id", "codigo")
);

-- RN-EQU-01: la existencia vive por depósito + artículo + variante. La
-- variante es nula en artículos sin variantes (índice único nulls not distinct).
CREATE TABLE "public"."existencias" (
  "deposito_id" bigint NOT NULL REFERENCES "public"."depositos"("id") ON DELETE restrict,
  "articulo_id" bigint NOT NULL REFERENCES "public"."articulos"("id") ON DELETE restrict,
  "variante_id" bigint REFERENCES "public"."articulo_variantes"("id") ON DELETE restrict,
  "cantidad" integer NOT NULL DEFAULT 0,
  CONSTRAINT "existencias_cantidad_no_negativa" CHECK ("cantidad" >= 0)
);
CREATE UNIQUE INDEX "existencias_clave_unica"
  ON "public"."existencias" ("deposito_id", "articulo_id", "variante_id") NULLS NOT DISTINCT;

CREATE TABLE "public"."stock_movimientos" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "deposito_id" bigint NOT NULL REFERENCES "public"."depositos"("id") ON DELETE restrict,
  "articulo_id" bigint NOT NULL REFERENCES "public"."articulos"("id") ON DELETE restrict,
  "variante_id" bigint REFERENCES "public"."articulo_variantes"("id") ON DELETE restrict,
  "tipo" "stock_movimiento_tipo" NOT NULL,
  "cantidad_delta" integer NOT NULL,
  "fecha" date NOT NULL,
  "motivo" text,
  "referencia" text,
  "entrega_linea_id" bigint,
  "grupo_traslado" uuid,
  CONSTRAINT "stock_movimientos_delta_no_cero" CHECK ("cantidad_delta" <> 0)
);
CREATE INDEX "stock_movimientos_deposito_fecha_idx" ON "public"."stock_movimientos" ("deposito_id", "fecha" DESC);
CREATE INDEX "stock_movimientos_articulo_idx" ON "public"."stock_movimientos" ("articulo_id", "variante_id");

CREATE TABLE "public"."equipos" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empresa_id" bigint NOT NULL REFERENCES "public"."empresas"("id") ON DELETE restrict,
  "articulo_id" bigint NOT NULL REFERENCES "public"."articulos"("id") ON DELETE restrict,
  "deposito_id" bigint NOT NULL REFERENCES "public"."depositos"("id") ON DELETE restrict,
  "codigo_interno" text NOT NULL,
  "marca" text,
  "modelo" text,
  "serie" text,
  "imei" text,
  "patente" text,
  "chasis" text,
  "estado" "equipo_estado" NOT NULL DEFAULT 'DISPONIBLE',
  "motivo_baja" text,
  "activo" boolean NOT NULL DEFAULT true,
  CONSTRAINT "equipos_codigo_no_vacio" CHECK (btrim("codigo_interno") <> ''),
  CONSTRAINT "equipos_empresa_codigo_unico" UNIQUE ("empresa_id", "codigo_interno")
);
CREATE UNIQUE INDEX "equipos_serie_unico" ON "public"."equipos" ("empresa_id", "serie") WHERE "serie" IS NOT NULL;
CREATE UNIQUE INDEX "equipos_imei_unico" ON "public"."equipos" ("empresa_id", "imei") WHERE "imei" IS NOT NULL;
CREATE UNIQUE INDEX "equipos_patente_unico" ON "public"."equipos" ("empresa_id", "patente") WHERE "patente" IS NOT NULL;
CREATE INDEX "equipos_disponibles_idx" ON "public"."equipos" ("deposito_id", "articulo_id") WHERE "estado" = 'DISPONIBLE';

CREATE TABLE "public"."entregas" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "empleado_id" bigint NOT NULL REFERENCES "public"."empleados"("id") ON DELETE restrict,
  "fecha" date NOT NULL,
  "observacion" text,
  "clave_idempotencia" text NOT NULL,
  "constancia_documento_id" bigint REFERENCES "public"."empleado_documentos"("id") ON DELETE restrict,
  CONSTRAINT "entregas_clave_no_vacia" CHECK (btrim("clave_idempotencia") <> ''),
  CONSTRAINT "entregas_empleado_clave_unica" UNIQUE ("empleado_id", "clave_idempotencia")
);
CREATE INDEX "entregas_empleado_fecha_idx" ON "public"."entregas" ("empleado_id", "fecha" DESC);

-- RN-EQU-03: cada línea guarda la copia aplicada del catálogo.
CREATE TABLE "public"."entrega_lineas" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "entrega_id" bigint NOT NULL REFERENCES "public"."entregas"("id") ON DELETE restrict,
  "articulo_id" bigint NOT NULL REFERENCES "public"."articulos"("id") ON DELETE restrict,
  "variante_id" bigint REFERENCES "public"."articulo_variantes"("id") ON DELETE restrict,
  "deposito_id" bigint NOT NULL REFERENCES "public"."depositos"("id") ON DELETE restrict,
  "equipo_id" bigint REFERENCES "public"."equipos"("id") ON DELETE restrict,
  "cantidad" integer NOT NULL,
  "tipo" "entrega_tipo" NOT NULL DEFAULT 'INICIAL',
  "motivo" text,
  "reinicia_plazo" boolean NOT NULL DEFAULT false,
  "articulo_nombre" text NOT NULL,
  "unidad_medida" "articulo_unidad_medida" NOT NULL,
  "seguimiento" "articulo_seguimiento" NOT NULL,
  "requiere_devolucion" boolean NOT NULL DEFAULT false,
  "renovacion_meses" integer,
  "proxima_renovacion_anterior" date,
  "proxima_renovacion_resultante" date,
  CONSTRAINT "entrega_lineas_cantidad_positiva" CHECK ("cantidad" > 0),
  CONSTRAINT "entrega_lineas_motivo_reemplazo" CHECK ("tipo" <> 'REEMPLAZO_ANTICIPADO' OR btrim(coalesce("motivo", '')) <> ''),
  CONSTRAINT "entrega_lineas_equipo_solo_unitario" CHECK ("equipo_id" IS NULL OR "seguimiento" = 'UNIDAD')
);
ALTER TABLE "public"."stock_movimientos"
  ADD CONSTRAINT "stock_movimientos_linea_fk" FOREIGN KEY ("entrega_linea_id")
  REFERENCES "public"."entrega_lineas"("id") ON DELETE restrict;
CREATE INDEX "entrega_lineas_entrega_idx" ON "public"."entrega_lineas" ("entrega_id");
CREATE INDEX "entrega_lineas_empleado_articulo_idx" ON "public"."entrega_lineas" ("articulo_id", "entrega_id");

CREATE TABLE "public"."devoluciones" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "entrega_linea_id" bigint NOT NULL REFERENCES "public"."entrega_lineas"("id") ON DELETE restrict,
  "fecha" date NOT NULL,
  "cantidad" integer NOT NULL,
  "estado" "devolucion_estado" NOT NULL,
  "deposito_id" bigint REFERENCES "public"."depositos"("id") ON DELETE restrict,
  "motivo" text,
  CONSTRAINT "devoluciones_cantidad_positiva" CHECK ("cantidad" > 0),
  CONSTRAINT "devoluciones_apta_con_deposito" CHECK ("estado" <> 'APTA' OR "deposito_id" IS NOT NULL)
);
CREATE INDEX "devoluciones_linea_idx" ON "public"."devoluciones" ("entrega_linea_id", "fecha");

ALTER TABLE "public"."depositos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."articulos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."articulo_variantes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."existencias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."stock_movimientos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."equipos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."entregas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."entrega_lineas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."devoluciones" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.depositos, public.articulos, public.articulo_variantes,
  public.existencias, public.stock_movimientos, public.equipos,
  public.entregas, public.entrega_lineas, public.devoluciones
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT SELECT ON TABLE public.depositos, public.articulos, public.articulo_variantes,
  public.existencias, public.stock_movimientos, public.equipos,
  public.entregas, public.entrega_lineas, public.devoluciones TO rrhh_app;
