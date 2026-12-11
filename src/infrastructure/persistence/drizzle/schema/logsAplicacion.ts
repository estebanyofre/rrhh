import { bigint, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Log técnico de errores del servidor cuando `LOG_DESTINO=base` (TK-32).
 * No es la auditoría de negocio (`auditoria_eventos`): acá va el JSON ya
 * redactado del fallo. `rrhh_app` solo tiene INSERT y RLS sin lecturas; la
 * consulta es de diagnóstico del dueño, fuera de la aplicación (ADR 0014).
 */
export const logsAplicacion = pgTable("logs_aplicacion", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  nivel: text("nivel").notNull(),
  operacion: text("operacion").notNull(),
  requestId: text("request_id"),
  codigo: text("codigo"),
  contexto: jsonb("contexto").$type<unknown>().notNull().default(sql`'{}'::jsonb`),
  detalle: jsonb("detalle").$type<unknown>().notNull().default(sql`'{}'::jsonb`),
}, (t) => [
  index("logs_aplicacion_creado_en_idx").on(t.creadoEn),
  index("logs_aplicacion_request_id_idx").on(t.requestId),
]);
