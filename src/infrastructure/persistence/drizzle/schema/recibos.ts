import { sql } from "drizzle-orm";
import {
  bigint, check, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { empresas } from "./organizacion";
import { lineasPlanilla } from "./lineasPlanilla";
import { usuarios } from "./identidad";

/** TK-74 · RN-REC-02: documento exacto emitido por línea pagada, versionado. */
export const recibosEmitidos = pgTable("recibos_emitidos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  lineaPlanillaId: bigint("linea_planilla_id", { mode: "number" }).notNull()
    .references(() => lineasPlanilla.id, { onDelete: "restrict" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  version: integer("version").notNull(),
  contenido: jsonb("contenido").notNull(),
  huella: text("huella").notNull(),
  emitidoPor: uuid("emitido_por").references(() => usuarios.id),
  emitidoEn: timestamp("emitido_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("recibos_emitidos_version_positiva", sql`${t.version} >= 1`),
  uniqueIndex("recibos_emitidos_linea_version_unica").on(t.lineaPlanillaId, t.version),
]);

/** TK-74 · RN-REC-03: evidencia de entrega por medio, una vez por medio. */
export const recibosEntregas = pgTable("recibos_entregas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  reciboId: bigint("recibo_id", { mode: "number" }).notNull()
    .references(() => recibosEmitidos.id, { onDelete: "restrict" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  medio: text("medio").notNull(),
  firmaModalidad: text("firma_modalidad").notNull(),
  incidencia: text("incidencia"),
  entregadaA: uuid("entregada_a").references(() => usuarios.id),
  registradaPor: uuid("registrada_por").references(() => usuarios.id),
  registradaEn: timestamp("registrada_en", { withTimezone: true }).notNull().defaultNow(),
  leidaEn: timestamp("leida_en", { withTimezone: true }),
}, (t) => [
  check("recibos_entregas_medio_valido", sql`${t.medio} in ('WEB', 'CORREO', 'PAPEL')`),
  check("recibos_entregas_firma_valida", sql`${t.firmaModalidad} in ('SIN_FIRMA', 'LECTURA_WEB', 'ESCRITA')`),
  uniqueIndex("recibos_entregas_unica_por_medio").on(t.reciboId, t.empleadoId, t.medio),
]);
