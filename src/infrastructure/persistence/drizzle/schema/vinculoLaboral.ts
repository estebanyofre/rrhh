import { sql } from "drizzle-orm";
import {
  bigint, check, date, index, pgTable, text, timestamp, uuid,
} from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { usuarios } from "./identidad";

/** TK-77 · RN-LEG-01: historial de vínculos del legajo (altas, bajas y reingresos). */
export const vinculosEmpleado = pgTable("vinculos_empleado", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  desde: date("desde").notNull(),
  hasta: date("hasta"),
  motivoBaja: text("motivo_baja"),
  registradoPor: uuid("registrado_por").references(() => usuarios.id),
  registradoEn: timestamp("registrado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("vinculos_empleado_rango_valido", sql`${t.hasta} is null or ${t.hasta} >= ${t.desde}`),
  index("vinculos_empleado_empleado_idx").on(t.empleadoId, t.desde),
]);

/** TK-77 · RN-LEG-05: evidencia de entrega de certificados tras el egreso (art. 80). */
export const certificadosEntregados = pgTable("certificados_entregados", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  tipo: text("tipo").notNull(),
  canal: text("canal").notNull(),
  fechaEntrega: date("fecha_entrega").notNull(),
  evidencia: text("evidencia"),
  registradoPor: uuid("registrado_por").references(() => usuarios.id),
  registradoEn: timestamp("registrado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("certificados_tipo_valido", sql`${t.tipo} in ('TRABAJO', 'SEGURIDAD_SOCIAL', 'CAPACITACIONES', 'COMPLETO')`),
  check("certificados_canal_valido", sql`${t.canal} in ('FISICO_SEDE', 'DIGITAL', 'ARCA_WEB')`),
  index("certificados_entregados_empleado_idx").on(t.empleadoId, t.fechaEntrega),
]);
