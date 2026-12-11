import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { articuloSeguimiento, articuloUnidadMedida, devolucionEstado, entregaTipo, equipoEstado, stockMovimientoTipo } from "./enums";
import { empleados } from "./empleados";
import { empresas } from "./organizacion";
import { empleadoDocumentos } from "./documentosLegajo";

/**
 * Entregas, equipos y depósitos (TK-19, RN-EQU-01 a RN-EQU-12). Las
 * existencias se controlan por depósito + artículo + variante y nunca se
 * mezclan; los saldos se bloquean en las funciones `private.*`. Cada línea
 * de entrega guarda la copia aplicada del catálogo (RN-EQU-03).
 */
export const depositos = pgTable("depositos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id, { onDelete: "restrict" }),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  activo: boolean("activo").notNull().default(true),
});

export const articulos = pgTable("articulos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id, { onDelete: "restrict" }),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  unidadMedida: articuloUnidadMedida("unidad_medida").notNull(),
  seguimiento: articuloSeguimiento("seguimiento").notNull(),
  requiereDevolucion: boolean("requiere_devolucion").notNull().default(false),
  renovacionMeses: integer("renovacion_meses"),
  activo: boolean("activo").notNull().default(true),
}, (t) => [
  check("articulos_renovacion_valida", sql`${t.renovacionMeses} is null or ${t.renovacionMeses} between 1 and 120`),
]);

export const articuloVariantes = pgTable("articulo_variantes", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  articuloId: bigint("articulo_id", { mode: "number" }).notNull().references(() => articulos.id, { onDelete: "cascade" }),
  codigo: text("codigo").notNull(),
  activo: boolean("activo").notNull().default(true),
});

export const existencias = pgTable("existencias", {
  depositoId: bigint("deposito_id", { mode: "number" }).notNull().references(() => depositos.id, { onDelete: "restrict" }),
  articuloId: bigint("articulo_id", { mode: "number" }).notNull().references(() => articulos.id, { onDelete: "restrict" }),
  varianteId: bigint("variante_id", { mode: "number" }).references(() => articuloVariantes.id, { onDelete: "restrict" }),
  cantidad: integer("cantidad").notNull().default(0),
}, (t) => [
  // La clave es un índice único nulls not distinct en la migración: la
  // variante puede ser nula y una PK de Drizzle no lo admite.
  check("existencias_cantidad_no_negativa", sql`${t.cantidad} >= 0`),
]);

export const stockMovimientos = pgTable("stock_movimientos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  depositoId: bigint("deposito_id", { mode: "number" }).notNull().references(() => depositos.id, { onDelete: "restrict" }),
  articuloId: bigint("articulo_id", { mode: "number" }).notNull().references(() => articulos.id, { onDelete: "restrict" }),
  varianteId: bigint("variante_id", { mode: "number" }).references(() => articuloVariantes.id, { onDelete: "restrict" }),
  tipo: stockMovimientoTipo("tipo").notNull(),
  cantidadDelta: integer("cantidad_delta").notNull(),
  fecha: date("fecha").notNull(),
  motivo: text("motivo"),
  referencia: text("referencia"),
  entregaLineaId: bigint("entrega_linea_id", { mode: "number" }).references(() => entregaLineas.id, { onDelete: "restrict" }),
  grupoTraslado: uuid("grupo_traslado"),
}, (t) => [
  check("stock_movimientos_delta_no_cero", sql`${t.cantidadDelta} <> 0`),
  index("stock_movimientos_deposito_fecha_idx").on(t.depositoId, t.fecha),
]);

export const equipos = pgTable("equipos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id, { onDelete: "restrict" }),
  articuloId: bigint("articulo_id", { mode: "number" }).notNull().references(() => articulos.id, { onDelete: "restrict" }),
  depositoId: bigint("deposito_id", { mode: "number" }).notNull().references(() => depositos.id, { onDelete: "restrict" }),
  codigoInterno: text("codigo_interno").notNull(),
  marca: text("marca"),
  modelo: text("modelo"),
  serie: text("serie"),
  imei: text("imei"),
  patente: text("patente"),
  chasis: text("chasis"),
  estado: equipoEstado("estado").notNull().default("DISPONIBLE"),
  motivoBaja: text("motivo_baja"),
  activo: boolean("activo").notNull().default(true),
}, (_t) => [
  index("equipos_disponibles_idx").on(_t.depositoId, _t.articuloId),
]);

export const entregas = pgTable("entregas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull().references(() => empleados.id, { onDelete: "restrict" }),
  fecha: date("fecha").notNull(),
  observacion: text("observacion"),
  claveIdempotencia: text("clave_idempotencia").notNull(),
  constanciaDocumentoId: bigint("constancia_documento_id", { mode: "number" }).references(() => empleadoDocumentos.id, { onDelete: "restrict" }),
}, (t) => [
  index("entregas_empleado_fecha_idx").on(t.empleadoId, t.fecha),
]);

export const entregaLineas = pgTable("entrega_lineas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  entregaId: bigint("entrega_id", { mode: "number" }).notNull().references(() => entregas.id, { onDelete: "restrict" }),
  articuloId: bigint("articulo_id", { mode: "number" }).notNull().references(() => articulos.id, { onDelete: "restrict" }),
  varianteId: bigint("variante_id", { mode: "number" }).references(() => articuloVariantes.id, { onDelete: "restrict" }),
  depositoId: bigint("deposito_id", { mode: "number" }).notNull().references(() => depositos.id, { onDelete: "restrict" }),
  equipoId: bigint("equipo_id", { mode: "number" }).references(() => equipos.id, { onDelete: "restrict" }),
  cantidad: integer("cantidad").notNull(),
  tipo: entregaTipo("tipo").notNull().default("INICIAL"),
  motivo: text("motivo"),
  reiniciaPlazo: boolean("reinicia_plazo").notNull().default(false),
  articuloNombre: text("articulo_nombre").notNull(),
  unidadMedida: articuloUnidadMedida("unidad_medida").notNull(),
  seguimiento: articuloSeguimiento("seguimiento").notNull(),
  requiereDevolucion: boolean("requiere_devolucion").notNull().default(false),
  renovacionMeses: integer("renovacion_meses"),
  proximaRenovacionAnterior: date("proxima_renovacion_anterior"),
  proximaRenovacionResultante: date("proxima_renovacion_resultante"),
}, (t) => [
  check("entrega_lineas_cantidad_positiva", sql`${t.cantidad} > 0`),
  index("entrega_lineas_entrega_idx").on(t.entregaId),
]);

export const devoluciones = pgTable("devoluciones", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  entregaLineaId: bigint("entrega_linea_id", { mode: "number" }).notNull().references(() => entregaLineas.id, { onDelete: "restrict" }),
  fecha: date("fecha").notNull(),
  cantidad: integer("cantidad").notNull(),
  estado: devolucionEstado("estado").notNull(),
  depositoId: bigint("deposito_id", { mode: "number" }).references(() => depositos.id, { onDelete: "restrict" }),
  motivo: text("motivo"),
}, (t) => [
  check("devoluciones_cantidad_positiva", sql`${t.cantidad} > 0`),
  index("devoluciones_linea_idx").on(t.entregaLineaId, t.fecha),
]);
