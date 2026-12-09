import { sql } from "drizzle-orm";
import { bigint, check, pgTable, smallint, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { usuarios } from "./identidad";

export const vacacionesSaldos = pgTable("vacaciones_saldos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  anioPeriodo: smallint("anio_periodo").notNull(),
  diasCorresponden: smallint("dias_corresponden").notNull(),
  aniosAntiguedad: smallint("anios_antiguedad").notNull(),
  diasTrabajados: smallint("dias_trabajados").notNull(),
  calculadoPor: uuid("calculado_por").references(() => usuarios.id),
  calculadoEn: timestamp("calculado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("vacaciones_saldos_empleado_periodo_unico").on(t.empleadoId, t.anioPeriodo),
  check("vacaciones_saldos_dias_no_negativos", sql`${t.diasCorresponden} >= 0`),
  check("vacaciones_saldos_antiguedad_no_negativa", sql`${t.aniosAntiguedad} >= 0`),
  check("vacaciones_saldos_dias_trabajados_no_negativos", sql`${t.diasTrabajados} >= 0`),
]);
