import { sql } from "drizzle-orm";
import { bigint, check, date, numeric, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { estadoPlanilla } from "./enums";
import { usuarios } from "./identidad";
import { empresas } from "./organizacion";

export const periodosLiquidacion = pgTable("periodos_liquidacion", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id),
  anio: smallint("anio").notNull(),
  mes: smallint("mes").notNull(),
  fechaDesde: date("fecha_desde").notNull(),
  fechaHasta: date("fecha_hasta").notNull(),
}, (t) => [
  uniqueIndex("periodos_liquidacion_unico").on(t.empresaId, t.anio, t.mes),
  check("periodos_liquidacion_mes_valido", sql`${t.mes} between 1 and 12`),
  check("periodos_liquidacion_desde_primer_dia", sql`extract(day from ${t.fechaDesde}) = 1`),
  check("periodos_liquidacion_hasta_ultimo_dia",
    sql`${t.fechaHasta} = (${t.fechaDesde} + interval '1 month' - interval '1 day')::date`),
]);

export const cargasHorarias = pgTable("cargas_horarias", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  periodoId: bigint("periodo_id", { mode: "number" }).notNull()
    .references(() => periodosLiquidacion.id, { onDelete: "restrict" }),
  horas: numeric("horas", { precision: 8, scale: 2 }).notNull(),
  observaciones: text("observaciones"),
  cargadoPor: uuid("cargado_por").references(() => usuarios.id),
}, (t) => [
  uniqueIndex("cargas_horarias_empleado_periodo").on(t.empleadoId, t.periodoId),
  check("cargas_horarias_no_negativas", sql`${t.horas} >= 0 and ${t.horas} <> 'NaN'::numeric`),
]);

export const planillas = pgTable("planillas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  periodoId: bigint("periodo_id", { mode: "number" }).notNull()
    .references(() => periodosLiquidacion.id, { onDelete: "restrict" }),
  estado: estadoPlanilla("estado").notNull().default("BORRADOR"),
  generadoPor: uuid("generado_por").references(() => usuarios.id),
  generadoEn: timestamp("generado_en", { withTimezone: true }),
  enviadoPor: uuid("enviado_por").references(() => usuarios.id),
  enviadoEn: timestamp("enviado_en", { withTimezone: true }),
  motivoDevolucion: text("motivo_devolucion"),
  pagadaEn: date("pagada_en"),
  observaciones: text("observaciones"),
  totalRemuneracionBruta: numeric("total_remuneracion_bruta", { precision: 12, scale: 2 }).notNull().default("0"),
  totalDescuentoFaltas: numeric("total_descuento_faltas", { precision: 12, scale: 2 }).notNull().default("0"),
  totalAportes: numeric("total_aportes", { precision: 12, scale: 2 }).notNull().default("0"),
  totalContribuciones: numeric("total_contribuciones", { precision: 12, scale: 2 }).notNull().default("0"),
  totalAjustes: numeric("total_ajustes", { precision: 12, scale: 2 }).notNull().default("0"),
  totalNetoRelacionDependencia: numeric("total_neto_relacion_dependencia", { precision: 12, scale: 2 }).notNull().default("0"),
  totalMonotributo: numeric("total_monotributo", { precision: 12, scale: 2 }).notNull().default("0"),
  totalNetoPagar: numeric("total_neto_pagar", { precision: 12, scale: 2 }).notNull().default("0"),
  totalCostoLaboral: numeric("total_costo_laboral", { precision: 12, scale: 2 }).notNull().default("0"),
}, (t) => [
  uniqueIndex("planillas_periodo_unico").on(t.periodoId),
  check("planillas_fecha_pago_coherente", sql`(${t.estado} = 'PAGADA') = (${t.pagadaEn} is not null)`),
]);
