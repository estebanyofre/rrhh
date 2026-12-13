import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { usuarios } from "./identidad";

export const empleadoDocumentos = pgTable("empleado_documentos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull().references(() => empleados.id, { onDelete: "cascade" }),
  titulo: text("titulo").notNull(),
  tipoDocumento: text("tipo_documento"),
  storagePath: text("storage_path").notNull().unique(),
  nombreArchivo: text("nombre_archivo").notNull(),
  mimeType: text("mime_type").notNull(),
  tamanoBytes: integer("tamano_bytes").notNull(),
  subidoPor: uuid("subido_por").references(() => usuarios.id, { onDelete: "set null" }),
  clasificacion: text("clasificacion").notNull().default("PENDIENTE"),
  borradoPendienteEn: timestamp("borrado_pendiente_en", { withTimezone: true }),
  borradoPendientePor: uuid("borrado_pendiente_por").references(() => usuarios.id, { onDelete: "set null" }),
  motivoBorrado: text("motivo_borrado"),
}, (t) => [
  check("empleado_documentos_tamano_valido", sql`${t.tamanoBytes} between 1 and 10485760`),
  check("empleado_documentos_clasificacion_valida", sql`${t.clasificacion} in ('PENDIENTE', 'SENSIBLE', 'NO_SENSIBLE')`),
  check("empleado_documentos_borrado_pendiente_valido", sql`(${t.borradoPendienteEn} is null) = (${t.motivoBorrado} is null) and (${t.motivoBorrado} is null or btrim(${t.motivoBorrado}) <> '')`),
]);
