import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, index, pgTable, smallint, text, timestamp, uuid,
} from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { empresas } from "./organizacion";
import { estadoSolicitud } from "./enums";
import { usuarios } from "./identidad";

/** TK-73 · RN-LIC-01: catálogo de tipos de licencia por empresa. */
export const tiposLicencia = pgTable("tipos_licencia", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  unidad: text("unidad").notNull().default("CORRIDOS"),
  dias: smallint("dias"),
  remunerada: boolean("remunerada").notNull().default(true),
  exigeCertificado: boolean("exige_certificado").notNull().default(false),
  categoria: text("categoria").notNull().default("OTRA"),
  activa: boolean("activa").notNull().default(true),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("tipos_licencia_codigo_no_vacio", sql`btrim(${t.codigo}) <> ''`),
  check("tipos_licencia_nombre_no_vacio", sql`btrim(${t.nombre}) <> ''`),
  check("tipos_licencia_unidad_valida", sql`${t.unidad} in ('CORRIDOS', 'HABILES')`),
  check("tipos_licencia_categoria_valida", sql`${t.categoria} in ('ESPECIAL', 'ENFERMEDAD_INCULPABLE', 'MATERNIDAD', 'OTRA')`),
  check("tipos_licencia_dias_validos", sql`${t.dias} is null or ${t.dias} >= 1`),
  index("tipos_licencia_empresa_codigo").on(t.empresaId, t.codigo),
]);

/** TK-73 · RN-LIC-02 a 06: solicitudes de licencia del empleado. */
export const solicitudesLicencia = pgTable("solicitudes_licencia", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  tipoLicenciaId: bigint("tipo_licencia_id", { mode: "number" }).notNull()
    .references(() => tiposLicencia.id, { onDelete: "restrict" }),
  fechaDesde: date("fecha_desde").notNull(),
  fechaHasta: date("fecha_hasta").notNull(),
  dias: smallint("dias").notNull(),
  estado: estadoSolicitud("estado").notNull().default("SOLICITADA"),
  motivo: text("motivo"),
  certificadoPresentado: boolean("certificado_presentado").notNull().default(false),
  origen: text("origen").notNull(),
  solicitadaPor: uuid("solicitada_por").references(() => usuarios.id),
  solicitadaEn: timestamp("solicitada_en", { withTimezone: true }),
  revisadaPor: uuid("revisada_por").references(() => usuarios.id),
  revisadaEn: timestamp("revisada_en", { withTimezone: true }),
  motivoRechazo: text("motivo_rechazo"),
  canceladaPor: uuid("cancelada_por").references(() => usuarios.id),
  canceladaEn: timestamp("cancelada_en", { withTimezone: true }),
  comentarioCancelacion: text("comentario_cancelacion"),
}, (t) => [
  check("solicitudes_licencia_fechas_validas", sql`${t.fechaHasta} >= ${t.fechaDesde}`),
  check("solicitudes_licencia_dias_corridos", sql`${t.dias} = (${t.fechaHasta} - ${t.fechaDesde}) + 1`),
  check("solicitudes_licencia_origen_valido", sql`${t.origen} in ('PROPIA', 'AUTORIZADA')`),
  check("solicitudes_licencia_rechazo_con_motivo", sql`(${t.estado} = 'RECHAZADA') = (${t.motivoRechazo} is not null)`),
  index("solicitudes_licencia_empleado_estado").on(t.empleadoId, t.estado, t.fechaDesde),
  index("solicitudes_licencia_tipo").on(t.tipoLicenciaId),
]);
