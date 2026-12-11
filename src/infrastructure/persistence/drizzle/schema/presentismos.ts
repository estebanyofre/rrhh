import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, index, numeric, pgTable, smallint, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { presentismoEstado, tipoBaseConcepto, tipoFormaConcepto } from "./enums";
import { categorias } from "./categorias";
import { empleados } from "./empleados";
import { planillas } from "./liquidacion";

/**
 * M4.2 (RN-LIQ-38 a RN-LIQ-41): la configuración del presentismo por categoría
 * y vigencia (UC-45), y la propuesta/decisión por línea de borrador (UC-46).
 * Ninguna propuesta pendiente se suma sola y bloquea el envío a Finanzas.
 */
export const presentismos = pgTable("presentismos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  categoriaId: bigint("categoria_id", { mode: "number" }).notNull()
    .references(() => categorias.id, { onDelete: "cascade" }),
  forma: tipoFormaConcepto("forma").notNull(),
  base: tipoBaseConcepto("base").notNull(),
  tasa: numeric("tasa", { precision: 6, scale: 3 }),
  montoCentavos: bigint("monto_centavos", { mode: "number" }),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
}, (t) => [
  check("presentismos_forma_coherente", sql`(${t.forma} = 'FIJO' and ${t.montoCentavos} is not null
      and ${t.montoCentavos} > 0 and ${t.tasa} is null)
    or (${t.forma} = 'PORCENTAJE' and ${t.tasa} is not null and ${t.montoCentavos} is null)`),
  check("presentismos_base_conocida", sql`${t.base} in ('SALARIO_BASICO', 'BRUTO_SIN_FALTAS')`),
  check("presentismos_desde_primer_dia", sql`extract(day from ${t.vigenteDesde}) = 1`),
  check("presentismos_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  index("presentismos_categoria_idx").on(t.categoriaId),
]);

/** Una propuesta por planilla y empleado, con la decisión auditada. */
export const presentismoPropuestas = pgTable("presentismo_propuestas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  planillaId: bigint("planilla_id", { mode: "number" }).notNull()
    .references(() => planillas.id, { onDelete: "cascade" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  categoriaId: bigint("categoria_id", { mode: "number" })
    .references(() => categorias.id, { onDelete: "set null" }),
  forma: tipoFormaConcepto("forma").notNull(),
  base: tipoBaseConcepto("base").notNull(),
  tasa: numeric("tasa", { precision: 6, scale: 3 }),
  montoCentavos: bigint("monto_centavos", { mode: "number" }),
  vigenciaUsada: date("vigencia_usada").notNull(),
  faltasInjustificadas: smallint("faltas_injustificadas").notNull().default(0),
  faltasJustificadas: smallint("faltas_justificadas").notNull().default(0),
  diasProgramados: smallint("dias_programados").notNull(),
  diasTrabajados: smallint("dias_trabajados").notNull(),
  importeCentavos: bigint("importe_centavos", { mode: "number" }).notNull(),
  estado: presentismoEstado("estado").notNull().default("PENDIENTE"),
  avisado: boolean("avisado").notNull().default(false),
  decididoPor: uuid("decidido_por"),
  decididoEn: timestamp("decidido_en", { withTimezone: true }),
  motivo: text("motivo"),
}, (t) => [
  uniqueIndex("presentismo_propuestas_unico").on(t.planillaId, t.empleadoId),
  index("presentismo_propuestas_planilla_idx").on(t.planillaId, t.estado),
  check("presentismo_propuestas_dias_validos", sql`${t.diasProgramados} >= 0
    and ${t.diasTrabajados} >= 0 and ${t.diasTrabajados} <= ${t.diasProgramados}`),
  check("presentismo_propuestas_importe_no_negativo", sql`${t.importeCentavos} >= 0`),
]);
