import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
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
}, (t) => [
  check("empleado_documentos_tamano_valido", sql`${t.tamanoBytes} between 1 and 10485760`),
]);
