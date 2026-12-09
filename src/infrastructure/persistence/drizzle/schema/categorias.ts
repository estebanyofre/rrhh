import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, numeric, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { modalidadCategoria } from "./enums";
import { empresas } from "./organizacion";

export const categorias = pgTable("categorias", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id, { onDelete: "restrict" }),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  modalidad: modalidadCategoria("modalidad").notNull(),
  activa: boolean("activa").notNull().default(true),
  observaciones: text("observaciones"),
}, (t) => [
  uniqueIndex("categorias_empresa_codigo_unico").on(t.empresaId, t.codigo),
  check("categorias_codigo_no_vacio", sql`btrim(${t.codigo}) <> ''`),
  check("categorias_nombre_no_vacio", sql`btrim(${t.nombre}) <> ''`),
]);

export const categoriaPrecios = pgTable("categoria_precios", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  categoriaId: bigint("categoria_id", { mode: "number" }).notNull().references(() => categorias.id, { onDelete: "cascade" }),
  importe: numeric("importe", { precision: 12, scale: 2 }).notNull(),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  motivo: text("motivo"),
}, (t) => [
  check("categoria_precios_importe_positivo", sql`${t.importe} > 0 and ${t.importe} <> 'NaN'::numeric`),
  check("categoria_precios_desde_primer_dia", sql`extract(day from ${t.vigenteDesde}) = 1`),
  check("categoria_precios_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  uniqueIndex("categoria_precios_unico_vigente").on(t.categoriaId).where(sql`${t.vigenteHasta} is null`),
]);
