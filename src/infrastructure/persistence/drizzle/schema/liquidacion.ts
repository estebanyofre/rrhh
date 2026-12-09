import { sql } from "drizzle-orm";
import { bigint, check, date, numeric, pgTable, smallint, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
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
