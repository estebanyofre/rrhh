import { sql } from "drizzle-orm";
import { bigint, check, pgTable, smallint } from "drizzle-orm/pg-core";
import { empresas } from "./organizacion";

export const escalasAntiguedad = pgTable("escalas_antiguedad", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  aniosDesde: smallint("anios_desde").notNull(),
  aniosHasta: smallint("anios_hasta"),
  dias: smallint("dias").notNull(),
}, (t) => [
  check("escalas_antiguedad_desde_valido", sql`${t.aniosDesde} >= 0`),
  check("escalas_antiguedad_hasta_valido", sql`${t.aniosHasta} > ${t.aniosDesde}`),
  check("escalas_antiguedad_dias_positivos", sql`${t.dias} > 0`),
]);
