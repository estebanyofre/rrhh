import { sql } from "drizzle-orm";
import { bigint, check, date, index, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { estadoSolicitud } from "./enums";
import { usuarios } from "./identidad";

export const solicitudesVacaciones = pgTable("solicitudes_vacaciones", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  anioPeriodo: smallint("anio_periodo").notNull(),
  fechaDesde: date("fecha_desde").notNull(),
  fechaHasta: date("fecha_hasta").notNull(),
  dias: smallint("dias").notNull(),
  estado: estadoSolicitud("estado").notNull().default("SOLICITADA"),
  comentarioSolicitud: text("comentario_solicitud"),
  solicitadaPor: uuid("solicitada_por").references(() => usuarios.id),
  solicitadaEn: timestamp("solicitada_en", { withTimezone: true }),
  revisadaPor: uuid("revisada_por").references(() => usuarios.id),
  revisadaEn: timestamp("revisada_en", { withTimezone: true }),
  motivoRechazo: text("motivo_rechazo"),
  canceladaPor: uuid("cancelada_por").references(() => usuarios.id),
  canceladaEn: timestamp("cancelada_en", { withTimezone: true }),
  comentarioCancelacion: text("comentario_cancelacion"),
  // TK-71 · RN-VAC-05/06: excepción documentada de ventana/tramo.
  excepcion: text("excepcion"),
  // TK-71 · RN-VAC-17: aviso escrito del inicio, registrado al aprobar.
  avisoFecha: date("aviso_fecha"),
  avisoMedio: text("aviso_medio"),
}, (t) => [
  check("solicitudes_vacaciones_fechas_validas", sql`${t.fechaHasta} >= ${t.fechaDesde}`),
  check("solicitudes_vacaciones_dias_corridos", sql`${t.dias} = (${t.fechaHasta} - ${t.fechaDesde}) + 1`),
  check("solicitudes_vacaciones_rechazo_con_motivo", sql`(${t.estado} = 'RECHAZADA') = (${t.motivoRechazo} is not null)`),
  check("solicitudes_vacaciones_aviso_completo", sql`${t.avisoFecha} is null = (${t.avisoMedio} is null or btrim(${t.avisoMedio}) = '')`),
  index("solicitudes_vacaciones_empleado_periodo").on(t.empleadoId, t.anioPeriodo),
  index("solicitudes_vacaciones_empleado_estado").on(t.empleadoId, t.estado, t.fechaDesde),
]);
