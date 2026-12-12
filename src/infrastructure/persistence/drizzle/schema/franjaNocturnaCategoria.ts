import { sql } from "drizzle-orm";
import { bigint, check, date, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { categorias } from "./categorias";

/**
 * TK-68 · UC-77 · RN-LIQ-49: la franja nocturna por categoría, con vigencia
 * e historial. Los extremos van en minutos desde las 00:00 (como los tramos
 * de horario); la franja debe contener la legal de 21:00–06:00: se puede
 * extender en sentido más favorable, nunca reducirla. Sin tasas ni cálculo
 * acá: la exclusión de solapamientos vive en la migración, como en
 * `presentismos`. Esta tabla se suma a `drizzle.config.ts` en la integración.
 */
export const categoriaFranjaNocturna = pgTable("categoria_franja_nocturna", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  categoriaId: bigint("categoria_id", { mode: "number" }).notNull()
    .references(() => categorias.id, { onDelete: "cascade" }),
  desdeMinutos: integer("desde_minutos").notNull(),
  hastaMinutos: integer("hasta_minutos").notNull(),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  motivo: text("motivo"),
}, (t) => [
  check("categoria_franja_nocturna_minutos_validos", sql`${t.desdeMinutos} between 0 and 1439
    and ${t.hastaMinutos} between 1 and 1440 and ${t.desdeMinutos} <> ${t.hastaMinutos}`),
  // Contiene la franja legal (21:00–06:00): inicio a más tardar 21:00 llegando
  // a la medianoche, y fin a las 06:00 o después cruzando la medianoche (o
  // desde las 00:00 sin cruzar). Misma regla que en el dominio y la migración.
  check("categoria_franja_nocturna_contiene_legal", sql`(
      ${t.desdeMinutos} <= 1260 and (${t.hastaMinutos} <= ${t.desdeMinutos} or ${t.hastaMinutos} = 1440)
    ) and (
      (${t.hastaMinutos} <= ${t.desdeMinutos} and ${t.hastaMinutos} >= 360)
      or (${t.hastaMinutos} > ${t.desdeMinutos} and ${t.desdeMinutos} = 0 and ${t.hastaMinutos} >= 360)
    )`),
  check("categoria_franja_nocturna_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  uniqueIndex("categoria_franja_nocturna_una_vigente").on(t.categoriaId).where(sql`${t.vigenteHasta} is null`),
  index("categoria_franja_nocturna_categoria_idx").on(t.categoriaId, t.vigenteDesde),
]);
