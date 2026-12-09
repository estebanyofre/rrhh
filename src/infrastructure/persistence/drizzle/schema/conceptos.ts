import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, numeric, pgTable, smallint, text, uniqueIndex } from "drizzle-orm/pg-core";
import { tipoConcepto } from "./enums";
import { empresas } from "./organizacion";

export const conceptos = pgTable("conceptos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  tipo: tipoConcepto("tipo").notNull(),
  orden: smallint("orden").notNull(),
  activo: boolean("activo").notNull().default(true),
}, (t) => [uniqueIndex("conceptos_empresa_codigo").on(t.empresaId, t.codigo)]);

export const conceptosValores = pgTable("conceptos_valores", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  conceptoId: bigint("concepto_id", { mode: "number" }).notNull()
    .references(() => conceptos.id, { onDelete: "cascade" }),
  tasa: numeric("tasa", { precision: 6, scale: 3 }).notNull(),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
}, (t) => [
  check("conceptos_valores_tasa_en_rango", sql`${t.tasa} >= 0 and ${t.tasa} <= 100 and ${t.tasa} <> 'NaN'::numeric`),
  check("conceptos_valores_desde_primer_dia", sql`extract(day from ${t.vigenteDesde}) = 1`),
  check("conceptos_valores_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
]);
