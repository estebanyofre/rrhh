import { sql } from "drizzle-orm";
import { bigint, boolean, check, numeric, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { empresas } from "./organizacion";

export const formasPago = pgTable("formas_pago", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id, { onDelete: "restrict" }),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  porcentajeRd: numeric("porcentaje_rd", { precision: 5, scale: 2 }).notNull(),
  porcentajeMt: numeric("porcentaje_mt", { precision: 5, scale: 2 }).notNull(),
  activo: boolean("activo").notNull().default(true),
}, (t) => [
  uniqueIndex("formas_pago_empresa_codigo_unico").on(t.empresaId, t.codigo),
  check("formas_pago_porcentajes_validos", sql`
    ${t.porcentajeRd} between 0 and 100 and ${t.porcentajeMt} between 0 and 100
    and ${t.porcentajeRd} + ${t.porcentajeMt} = 100
  `),
]);
