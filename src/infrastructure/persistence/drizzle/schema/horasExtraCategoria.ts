import { sql } from "drizzle-orm";
import { bigint, check, date, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { horasExtraAlcance } from "./enums";
import { categorias } from "./categorias";

/**
 * TK-67: la configuración de horas extra por categoría, con vigencia e
 * historial. Un criterio por vigencia (diario o mensual, excluyentes) con
 * su umbral en minutos; el divisor es propio de cada categoría de modalidad
 * mensual e independiente del umbral. La exclusión de solapamientos vive en
 * la migración, como en `presentismos`.
 */
export const categoriaHorasExtra = pgTable("categoria_horas_extra", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  categoriaId: bigint("categoria_id", { mode: "number" }).notNull()
    .references(() => categorias.id, { onDelete: "cascade" }),
  alcance: horasExtraAlcance("alcance").notNull(),
  umbralMinutos: integer("umbral_minutos").notNull(),
  divisorHoras: integer("divisor_horas"),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  motivo: text("motivo"),
}, (t) => [
  check("categoria_horas_extra_umbral_valido", sql`(${t.alcance} = 'DIARIO' and ${t.umbralMinutos} between 0 and 1440)
    or (${t.alcance} = 'MENSUAL' and ${t.umbralMinutos} between 0 and 44640)`),
  check("categoria_horas_extra_divisor_valido", sql`${t.divisorHoras} is null or ${t.divisorHoras} > 0`),
  check("categoria_horas_extra_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  uniqueIndex("categoria_horas_extra_una_vigente").on(t.categoriaId).where(sql`${t.vigenteHasta} is null`),
  index("categoria_horas_extra_categoria_idx").on(t.categoriaId, t.vigenteDesde),
]);
