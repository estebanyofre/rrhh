import { bigint, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Solo se agrega; nunca se modifica ni se borra (RN-AUD-01). Por eso no lleva
 * `actualizado_en` y el rol de la aplicación solo tiene `INSERT`.
 * `usuario_id` no tiene foránea a propósito: la historia se conserva aunque el
 * usuario desaparezca.
 */
export const auditoriaEventos = pgTable("auditoria_eventos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  usuarioId: uuid("usuario_id"),
  accion: text("accion").notNull(),
  entidad: text("entidad").notNull(),
  entidadId: bigint("entidad_id", { mode: "number" }),
  datosAnteriores: jsonb("datos_anteriores").$type<unknown>(),
  datosNuevos: jsonb("datos_nuevos").$type<unknown>().notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("auditoria_eventos_entidad_idx").on(t.entidad, t.entidadId),
  index("auditoria_eventos_usuario_idx").on(t.usuarioId, t.creadoEn),
]);

