import { sql } from "drizzle-orm";
import { bigint, check, date, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { empresas } from "./organizacion";
import { tipoRecargoHoras } from "./enums";

/**
 * Recargos de horas extra por tipo de día, con vigencia (M2.3, UC-43,
 * RN-LIQ-26). La tasa va en milésimas de punto porcentual, como todas las
 * tasas del sistema (50 % = 50000). Valores iniciales del art. 201 LCT 20.744
 * los carga el seed con advertencia de validación del contador; editar un
 * recargo vigente cierra la vigencia anterior el día previo y abre la nueva.
 */
export const recargosHoras = pgTable("recargos_horas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "cascade" }),
  tipo: tipoRecargoHoras("tipo").notNull(),
  tasaMilesimas: integer("tasa_milesimas").notNull(),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  motivo: text("motivo"),
}, (t) => [
  check("recargos_horas_tasa_valida", sql`${t.tasaMilesimas} >= 0 and ${t.tasaMilesimas} <= 100000`),
  check("recargos_horas_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  uniqueIndex("recargos_horas_unico_vigente").on(t.empresaId, t.tipo).where(sql`${t.vigenteHasta} is null`),
  index("recargos_horas_empresa_idx").on(t.empresaId, t.tipo, t.vigenteDesde),
]);
