import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, index, integer, numeric, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { presentismoEstado, tipoBaseConcepto, tipoFormaConcepto } from "./enums";
import { categorias } from "./categorias";
import { empleados } from "./empleados";
import { planillas } from "./liquidacion";

/** TK-67: efecto ante faltas computables, unidad de prorrateo y criterio. */
export const presentismoEfecto = pgEnum("presentismo_efecto", ["PERDIDA_TOTAL", "PRORRATEO"]);
export const presentismoProrrateo = pgEnum("presentismo_prorrateo", ["DIAS", "HORAS"]);
export const presentismoCriterio = pgEnum("presentismo_criterio", ["ANTERIOR", "CONFIRMADO"]);
export const presentismoIncidenciaTipo = pgEnum("presentismo_incidencia_tipo", ["TARDANZA", "SALIDA_ANTICIPADA"]);
export const presentismoIncidenciaEstado = pgEnum("presentismo_incidencia_estado", ["CONFIRMADA", "PENDIENTE"]);

/**
 * M4.2 (RN-LIQ-38 a RN-LIQ-41): la configuración del presentismo por categoría
 * y vigencia (UC-45), y la propuesta/decisión por línea de borrador (UC-46).
 * Ninguna propuesta pendiente se suma sola y bloquea el envío a Finanzas.
 */
export const presentismos = pgTable("presentismos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  categoriaId: bigint("categoria_id", { mode: "number" }).notNull()
    .references(() => categorias.id, { onDelete: "cascade" }),
  forma: tipoFormaConcepto("forma").notNull(),
  base: tipoBaseConcepto("base").notNull(),
  tasa: numeric("tasa", { precision: 6, scale: 3 }),
  montoCentavos: bigint("monto_centavos", { mode: "number" }),
  efecto: presentismoEfecto("efecto").notNull().default("PERDIDA_TOTAL"),
  prorrateoPor: presentismoProrrateo("prorrateo_por").notNull().default("DIAS"),
  criterio: presentismoCriterio("criterio").notNull().default("ANTERIOR"),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
}, (t) => [
  check("presentismos_forma_coherente", sql`(${t.forma} = 'FIJO' and ${t.montoCentavos} is not null
      and ${t.montoCentavos} > 0 and ${t.tasa} is null)
    or (${t.forma} = 'PORCENTAJE' and ${t.tasa} is not null and ${t.montoCentavos} is null)`),
  check("presentismos_base_conocida", sql`${t.base} in ('SALARIO_BASICO', 'BRUTO_SIN_FALTAS')`),
  check("presentismos_desde_primer_dia", sql`extract(day from ${t.vigenteDesde}) = 1`),
  check("presentismos_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  index("presentismos_categoria_idx").on(t.categoriaId),
]);

/** Una propuesta por planilla y empleado, con la decisión auditada. */
export const presentismoPropuestas = pgTable("presentismo_propuestas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  planillaId: bigint("planilla_id", { mode: "number" }).notNull()
    .references(() => planillas.id, { onDelete: "cascade" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  categoriaId: bigint("categoria_id", { mode: "number" })
    .references(() => categorias.id, { onDelete: "set null" }),
  forma: tipoFormaConcepto("forma").notNull(),
  base: tipoBaseConcepto("base").notNull(),
  tasa: numeric("tasa", { precision: 6, scale: 3 }),
  montoCentavos: bigint("monto_centavos", { mode: "number" }),
  vigenciaUsada: date("vigencia_usada").notNull(),
  faltasInjustificadas: smallint("faltas_injustificadas").notNull().default(0),
  faltasJustificadas: smallint("faltas_justificadas").notNull().default(0),
  faltasPendientes: smallint("faltas_pendientes").notNull().default(0),
  diasProgramados: smallint("dias_programados").notNull(),
  diasTrabajados: smallint("dias_trabajados").notNull(),
  minutosProgramados: integer("minutos_programados").notNull().default(0),
  minutosTrabajados: integer("minutos_trabajados").notNull().default(0),
  incidenciasMinutos: integer("incidencias_minutos").notNull().default(0),
  datosInsuficientes: boolean("datos_insuficientes").notNull().default(false),
  efecto: presentismoEfecto("efecto").notNull().default("PERDIDA_TOTAL"),
  prorrateoPor: presentismoProrrateo("prorrateo_por").notNull().default("DIAS"),
  criterio: presentismoCriterio("criterio").notNull().default("ANTERIOR"),
  importeLlenoCentavos: bigint("importe_lleno_centavos", { mode: "number" }).notNull().default(0),
  importeAplicadoCentavos: bigint("importe_aplicado_centavos", { mode: "number" }),
  importeCentavos: bigint("importe_centavos", { mode: "number" }).notNull(),
  estado: presentismoEstado("estado").notNull().default("PENDIENTE"),
  avisado: boolean("avisado").notNull().default(false),
  decididoPor: uuid("decidido_por"),
  decididoEn: timestamp("decidido_en", { withTimezone: true }),
  motivo: text("motivo"),
}, (t) => [
  uniqueIndex("presentismo_propuestas_unico").on(t.planillaId, t.empleadoId),
  index("presentismo_propuestas_planilla_idx").on(t.planillaId, t.estado),
  check("presentismo_propuestas_dias_validos", sql`${t.diasProgramados} >= 0
    and ${t.diasTrabajados} >= 0 and ${t.diasTrabajados} <= ${t.diasProgramados}`),
  check("presentismo_propuestas_importe_no_negativo", sql`${t.importeCentavos} >= 0`),
  check("presentismo_propuestas_pendientes_validas", sql`${t.faltasPendientes} >= 0`),
  check("presentismo_propuestas_minutos_validos", sql`${t.minutosProgramados} >= 0
    and ${t.minutosTrabajados} >= 0 and ${t.minutosTrabajados} <= ${t.minutosProgramados}
    and ${t.incidenciasMinutos} >= 0`),
  check("presentismo_propuestas_importe_lleno_no_negativo", sql`${t.importeLlenoCentavos} >= 0`),
  check("presentismo_propuestas_importe_aplicado_no_negativo",
    sql`${t.importeAplicadoCentavos} is null or ${t.importeAplicadoCentavos} >= 0`),
]);

/** TK-67: tardanzas y salidas anticipadas por empleado y fecha. */
export const presentismoIncidencias = pgTable("presentismo_incidencias", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  fecha: date("fecha").notNull(),
  tipo: presentismoIncidenciaTipo("tipo").notNull(),
  minutos: integer("minutos").notNull(),
  estado: presentismoIncidenciaEstado("estado").notNull().default("CONFIRMADA"),
  motivo: text("motivo"),
  creadoPor: uuid("creado_por"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("presentismo_incidencias_empleado_fecha_idx").on(t.empleadoId, t.fecha, t.estado),
  check("presentismo_incidencias_minutos_validos", sql`${t.minutos} > 0 and ${t.minutos} <= 1440`),
]);
