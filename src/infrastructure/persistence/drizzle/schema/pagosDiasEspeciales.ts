import { sql } from "drizzle-orm";
import { bigint, check, date, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { empresas } from "./organizacion";
import { diaEspecialCaso } from "./enums";

/**
 * TK-103 · UC-101 (RN-LIQ-51): porcentajes de pago de días especiales por
 * empresa, caso y vigencia, en milésimas de punto (100 % = 100000; el rango
 * de dominio es 0..200000). Mismo patrón que `recargos_horas`: una sola
 * vigencia abierta por empresa y caso, y guardar una nueva cierra la
 * anterior el día previo en la misma transacción. Los valores iniciales se
 * siembran al crear cada empresa (trigger en la migración).
 */
export const porcentajesDiasEspeciales = pgTable("porcentajes_dias_especiales", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "cascade" }),
  caso: diaEspecialCaso("caso").notNull(),
  tasaMilesimas: integer("tasa_milesimas").notNull(),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  motivo: text("motivo"),
}, (t) => [
  check("porcentajes_dias_especiales_tasa_valida", sql`${t.tasaMilesimas} >= 0 and ${t.tasaMilesimas} <= 200000`),
  check("porcentajes_dias_especiales_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  uniqueIndex("porcentajes_dias_especiales_unico_vigente").on(t.empresaId, t.caso).where(sql`${t.vigenteHasta} is null`),
  index("porcentajes_dias_especiales_empresa_idx").on(t.empresaId, t.caso, t.vigenteDesde),
]);
