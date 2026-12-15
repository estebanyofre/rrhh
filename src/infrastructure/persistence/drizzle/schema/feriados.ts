import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { tipoCalendario } from "./enums";
import { empleados } from "./empleados";
import { empresas } from "./organizacion";

/**
 * TK-68 · UC-75 (RN-LIQ-47): calendario por empresa —fecha, nombre y tipo
 * (feriado nacional o día no laborable)— con unicidad empresa+fecha: una
 * fecha no puede cargarse dos veces en la misma empresa.
 *
 * TK-68 · UC-76 (RN-LIQ-48): confirmación de tramos efectivamente trabajados
 * por un empleado en un feriado nacional, con motivo y autoría de la última
 * confirmación o corrección. Una confirmación sin tramos significa «no
 * trabajó». Los solapes entre tramos los verifica la función
 * `private.guardar_confirmacion_feriado`, porque un tramo que cruza medianoche
 * no se expresa como rango simple.
 */
export const calendarioEmpresa = pgTable("calendario_empresa", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "cascade" }),
  fecha: date("fecha").notNull(),
  nombre: text("nombre").notNull(),
  tipo: tipoCalendario("tipo").notNull(),
  /** TK-103 · RN-LIQ-54: paga las horas programadas si no se trabaja; solo en día no laborable. */
  pagaSiNoTrabaja: boolean("paga_si_no_trabaja").notNull().default(false),
}, (t) => [
  check("calendario_empresa_nombre_no_vacio", sql`btrim(${t.nombre}) <> ''`),
  check("calendario_empresa_paga_solo_no_laborable", sql`not ${t.pagaSiNoTrabaja} or ${t.tipo} = 'DIA_NO_LABORABLE'`),
  uniqueIndex("calendario_empresa_fecha_unica").on(t.empresaId, t.fecha),
]);

export const feriadoConfirmaciones = pgTable("feriado_confirmaciones", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  calendarioId: bigint("calendario_id", { mode: "number" }).notNull()
    .references(() => calendarioEmpresa.id, { onDelete: "cascade" }),
  motivo: text("motivo").notNull(),
  confirmadoPor: uuid("confirmado_por").notNull(),
  confirmadoEn: timestamp("confirmado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("feriado_confirmaciones_motivo_no_vacio", sql`btrim(${t.motivo}) <> ''`),
  uniqueIndex("feriado_confirmaciones_empleado_calendario_unico").on(t.empleadoId, t.calendarioId),
]);

export const feriadoConfirmacionTramos = pgTable("feriado_confirmacion_tramos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  confirmacionId: bigint("confirmacion_id", { mode: "number" }).notNull()
    .references(() => feriadoConfirmaciones.id, { onDelete: "cascade" }),
  desde: smallint("desde").notNull(),
  hasta: smallint("hasta").notNull(),
}, (t) => [
  check("feriado_confirmacion_tramos_desde_valido", sql`${t.desde} between 0 and 1439`),
  check("feriado_confirmacion_tramos_hasta_valido", sql`${t.hasta} between 1 and 1440`),
  check("feriado_confirmacion_tramos_no_vacio", sql`${t.desde} <> ${t.hasta}`),
  index("feriado_confirmacion_tramos_confirmacion_idx").on(t.confirmacionId, t.desde),
]);
