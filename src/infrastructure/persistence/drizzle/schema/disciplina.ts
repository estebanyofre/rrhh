import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { estadoJustificacion, estadoSancion } from "./enums";
import { usuarios } from "./identidad";
import { empresas } from "./organizacion";

export const tiposFalta = pgTable("tipos_falta", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  descuentaSueldo: boolean("descuenta_sueldo").notNull(),
  exigeCertificado: boolean("exige_certificado").notNull().default(false),
  activo: boolean("activo").notNull().default(true),
}, (t) => [uniqueIndex("tipos_falta_empresa_codigo").on(t.empresaId, t.codigo)]);

export const nivelesSancion = pgTable("niveles_sancion", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull().references(() => empresas.id),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  pesoRiesgo: smallint("peso_riesgo").notNull(),
  vigenciaMeses: smallint("vigencia_meses").notNull(),
  activo: boolean("activo").notNull().default(true),
}, (t) => [
  uniqueIndex("niveles_sancion_empresa_codigo").on(t.empresaId, t.codigo),
  check("niveles_sancion_peso_positivo", sql`${t.pesoRiesgo} > 0`),
  check("niveles_sancion_vigencia_positiva", sql`${t.vigenciaMeses} > 0`),
]);

export const faltas = pgTable("faltas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull().references(() => empleados.id, { onDelete: "restrict" }),
  tipoFaltaId: bigint("tipo_falta_id", { mode: "number" }).notNull().references(() => tiposFalta.id, { onDelete: "restrict" }),
  descuentaSueldo: boolean("descuenta_sueldo").notNull().default(false),
  exigeCertificado: boolean("exige_certificado").notNull().default(false),
  fechaDesde: date("fecha_desde").notNull(),
  fechaHasta: date("fecha_hasta").notNull(),
  estadoJustificacion: estadoJustificacion("estado_justificacion").notNull().default("SIN_JUSTIFICAR"),
  justificacion: text("justificacion"),
  observaciones: text("observaciones"),
  revisadaPor: uuid("revisada_por").references(() => usuarios.id),
  revisadaEn: timestamp("revisada_en", { withTimezone: true }),
  motivoRechazo: text("motivo_rechazo"),
}, (t) => [
  index("faltas_empleado_fecha").on(t.empleadoId, t.fechaDesde),
  index("faltas_estado").on(t.estadoJustificacion),
  check("faltas_fechas_validas", sql`${t.fechaHasta} >= ${t.fechaDesde}`),
  check("faltas_justificacion_presente", sql`${t.estadoJustificacion} = 'SIN_JUSTIFICAR' or ${t.justificacion} is not null`),
  check("faltas_motivo_rechazo", sql`(${t.estadoJustificacion} = 'RECHAZADA') = (${t.motivoRechazo} is not null)`),
]);

export const faltaAdjuntos = pgTable("falta_adjuntos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  faltaId: bigint("falta_id", { mode: "number" }).notNull().references(() => faltas.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull().unique(),
  nombreArchivo: text("nombre_archivo").notNull(),
  mimeType: text("mime_type").notNull(),
  tamanoBytes: integer("tamano_bytes").notNull(),
  subidoPor: uuid("subido_por").references(() => usuarios.id, { onDelete: "set null" }),
  borradoPendienteEn: timestamp("borrado_pendiente_en", { withTimezone: true }),
  borradoPendientePor: uuid("borrado_pendiente_por").references(() => usuarios.id, { onDelete: "set null" }),
  motivoBorrado: text("motivo_borrado"),
}, (t) => [
  index("falta_adjuntos_falta").on(t.faltaId),
  check("falta_adjuntos_tamano_valido", sql`${t.tamanoBytes} between 1 and 10485760`),
  check("falta_adjuntos_borrado_pendiente_valido", sql`(${t.borradoPendienteEn} is null) = (${t.motivoBorrado} is null) and (${t.motivoBorrado} is null or btrim(${t.motivoBorrado}) <> '')`),
]);

export const sanciones = pgTable("sanciones", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull().references(() => empleados.id, { onDelete: "restrict" }),
  nivelSancionId: bigint("nivel_sancion_id", { mode: "number" }).notNull().references(() => nivelesSancion.id, { onDelete: "restrict" }),
  fechaHecho: date("fecha_hecho").notNull(),
  fechaAplicacion: date("fecha_aplicacion").notNull(),
  titulo: text("titulo").notNull(),
  descripcion: text("descripcion"),
  estado: estadoSancion("estado").notNull().default("VIGENTE"),
  vencimientoEn: date("vencimiento_en").notNull(),
  impuestaPor: uuid("impuesta_por").notNull().references(() => usuarios.id),
  anuladaPor: uuid("anulada_por").references(() => usuarios.id),
  motivoAnulacion: text("motivo_anulacion"),
}, (t) => [
  index("sanciones_nivel").on(t.nivelSancionId),
  index("sanciones_empleado_fecha").on(t.empleadoId, t.fechaAplicacion),
  index("sanciones_estado_vencimiento").on(t.estado, t.vencimientoEn),
  check("sanciones_fechas_validas", sql`${t.fechaAplicacion} >= ${t.fechaHecho}`),
  check("sanciones_motivo_anulacion", sql`(${t.estado} = 'ANULADA') = (${t.motivoAnulacion} is not null)`),
]);
