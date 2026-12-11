import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, numeric, pgTable, smallint, text, uniqueIndex } from "drizzle-orm/pg-core";
import { tipoAlcanceConcepto, tipoBaseConcepto, tipoConcepto, tipoEtapaConcepto, tipoFormaConcepto } from "./enums";
import { empresas } from "./organizacion";
import { categorias } from "./categorias";
import { empleados } from "./empleados";

/**
 * M4.1 (RN-LIQ-33 a RN-LIQ-37): el catálogo de conceptos con alcance, y sus
 * vigencias con etapa (bruto/neto), base porcentual, forma (fijo o
 * porcentaje) y orden de aplicación. Aportes y contribuciones conservan su
 * semántica vigente y no usan etapa, base ni forma.
 */
export const conceptos = pgTable("conceptos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  tipo: tipoConcepto("tipo").notNull(),
  alcance: tipoAlcanceConcepto("alcance").notNull().default("CATEGORIA"),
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
  etapa: tipoEtapaConcepto("etapa"),
  base: tipoBaseConcepto("base"),
  forma: tipoFormaConcepto("forma"),
  montoCentavos: bigint("monto_centavos", { mode: "number" }),
  ordenAplicacion: smallint("orden_aplicacion"),
}, (t) => [
  check("conceptos_valores_tasa_en_rango", sql`${t.tasa} >= 0 and ${t.tasa} <= 100 and ${t.tasa} <> 'NaN'::numeric`),
  check("conceptos_valores_desde_primer_dia", sql`extract(day from ${t.vigenteDesde}) = 1`),
  check("conceptos_valores_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  check("conceptos_valores_forma_coherente", sql`(${t.forma} is null and ${t.montoCentavos} is null)
    or (${t.forma} = 'FIJO' and ${t.montoCentavos} is not null and ${t.montoCentavos} > 0)
    or (${t.forma} = 'PORCENTAJE' and ${t.montoCentavos} is null)`),
]);

/**
 * RN-LIQ-33: la asignación es por empleado o por categoría, nunca ambas, y
 * rige por vigencia sin solapamientos. El alta en el catálogo no aplica sola.
 */
export const conceptosAsignaciones = pgTable("conceptos_asignaciones", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  conceptoId: bigint("concepto_id", { mode: "number" }).notNull()
    .references(() => conceptos.id, { onDelete: "cascade" }),
  empleadoId: bigint("empleado_id", { mode: "number" })
    .references(() => empleados.id, { onDelete: "cascade" }),
  categoriaId: bigint("categoria_id", { mode: "number" })
    .references(() => categorias.id, { onDelete: "cascade" }),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
}, (t) => [
  check("conceptos_asignaciones_alcance_unico", sql`(${t.empleadoId} is null) <> (${t.categoriaId} is null)`),
  check("conceptos_asignaciones_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  index("conceptos_asignaciones_concepto_idx").on(t.conceptoId),
]);
