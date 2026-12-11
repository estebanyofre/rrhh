import { sql } from "drizzle-orm";
import { bigint, check, date, index, pgTable, smallint, text } from "drizzle-orm/pg-core";
import { modoHorasAdicionales } from "./enums";
import { empleados } from "./empleados";

/**
 * Horas adicionales por empleado y fecha (M2.2, UC-42, RN-HOR-11 y RN-HOR-12).
 * Un solo modo por fila: minutos declarados o tramo trabajado (que puede
 * cruzar medianoche con las mismas reglas de los tramos de horario). Motivo
 * obligatorio; sin efecto monetario y sin estado de aprobación hasta que
 * M2.3/M4 lo decidan. La duplicación exacta (reintento o doble envío) se
 * rechaza con unicidad `nulls not distinct`; el solape de tramos de una fecha
 * lo verifica la función `private.guardar_horas_adicionales`, porque un tramo
 * que cruza medianoche no se expresa como rango simple.
 */
export const horasAdicionales = pgTable("horas_adicionales", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  fecha: date("fecha").notNull(),
  modo: modoHorasAdicionales("modo").notNull(),
  minutos: smallint("minutos"),
  tramoDesde: smallint("tramo_desde"),
  tramoHasta: smallint("tramo_hasta"),
  motivo: text("motivo").notNull(),
}, (t) => [
  check("horas_adicionales_minutos", sql`
    (${t.modo} = 'MINUTOS' and ${t.minutos} between 1 and 1440
      and ${t.tramoDesde} is null and ${t.tramoHasta} is null)
    or (${t.modo} = 'TRAMO' and ${t.minutos} is null
      and ${t.tramoDesde} between 0 and 1439 and ${t.tramoHasta} between 1 and 1440
      and ${t.tramoDesde} <> ${t.tramoHasta})`),
  check("horas_adicionales_motivo_no_vacio", sql`btrim(${t.motivo}) <> ''`),
  index("horas_adicionales_empleado_fecha_idx").on(t.empleadoId, t.fecha),
]);
