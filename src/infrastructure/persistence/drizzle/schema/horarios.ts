import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, pgTable, smallint, text, uniqueIndex } from "drizzle-orm/pg-core";
import { tipoReglaHorario } from "./enums";
import { empleados } from "./empleados";

/**
 * Horarios por empleado (M2.1, docs/03-der.md sección 4). Las horas de los
 * tramos son minutos desde la medianoche del día que rige el tramo: `desde`
 * 0 a 1439, `hasta` 1 a 1440; `hasta <= desde` significa que el tramo cruza
 * medianoche. La exclusión de solapamiento de vigencias y la unicidad con
 * nulos de las reglas se agregan a mano en la migración (RN-HOR-01 y
 * RN-HOR-02), como el resto de las restricciones de exclusión del proyecto.
 */
export const empleadoHorarios = pgTable("empleado_horarios", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  semanasCiclo: smallint("semanas_ciclo").notNull().default(1),
  motivo: text("motivo"),
}, (t) => [
  check("empleado_horarios_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  check("empleado_horarios_ciclo_valido", sql`${t.semanasCiclo} between 1 and 26`),
  uniqueIndex("empleado_horarios_unico_vigente").on(t.empleadoId).where(sql`${t.vigenteHasta} is null`),
  index("empleado_horarios_empleado_idx").on(t.empleadoId, t.vigenteDesde),
]);

export const empleadoHorarioReglas = pgTable("empleado_horario_reglas", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  horarioId: bigint("horario_id", { mode: "number" }).notNull()
    .references(() => empleadoHorarios.id, { onDelete: "cascade" }),
  tipo: tipoReglaHorario("tipo").notNull(),
  /** 1 = lunes … 7 = domingo (RN-HOR-02 y RN-HOR-05). */
  diaSemana: smallint("dia_semana").notNull(),
  /** Semana del ciclo para SEMANAL; nulo en MENSUAL. */
  semanaCiclo: smallint("semana_ciclo"),
  /** N-ésima ocurrencia en el mes (1 a 5) para MENSUAL; nulo en SEMANAL. */
  ocurrencia: smallint("ocurrencia"),
}, (t) => [
  check("empleado_horario_reglas_dia_valido", sql`${t.diaSemana} between 1 and 7`),
  check("empleado_horario_reglas_tipo_coherente", sql`
    (${t.tipo} = 'SEMANAL' and ${t.semanaCiclo} is not null and ${t.ocurrencia} is null
      and ${t.semanaCiclo} >= 1)
    or (${t.tipo} = 'MENSUAL' and ${t.ocurrencia} is not null and ${t.semanaCiclo} is null
      and ${t.ocurrencia} between 1 and 5)`),
  index("empleado_horario_reglas_horario_idx").on(t.horarioId),
]);

export const empleadoHorarioExcepciones = pgTable("empleado_horario_excepciones", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  horarioId: bigint("horario_id", { mode: "number" }).notNull()
    .references(() => empleadoHorarios.id, { onDelete: "cascade" }),
  fecha: date("fecha").notNull(),
  /** Verdadero: el día queda sin jornada (por ejemplo, un feriado). */
  sinJornada: boolean("sin_jornada").notNull(),
}, (t) => [
  uniqueIndex("empleado_horario_excepciones_fecha_unico").on(t.horarioId, t.fecha),
  index("empleado_horario_excepciones_horario_idx").on(t.horarioId, t.fecha),
]);

export const empleadoHorarioTramos = pgTable("empleado_horario_tramos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  /** Exactamente uno de los dos padres: la regla o la excepción. */
  reglaId: bigint("regla_id", { mode: "number" }).references(() => empleadoHorarioReglas.id, { onDelete: "cascade" }),
  excepcionId: bigint("excepcion_id", { mode: "number" }).references(() => empleadoHorarioExcepciones.id, { onDelete: "cascade" }),
  minutoDesde: smallint("minuto_desde").notNull(),
  minutoHasta: smallint("minuto_hasta").notNull(),
}, (t) => [
  check("empleado_horario_tramos_desde_valido", sql`${t.minutoDesde} between 0 and 1439`),
  check("empleado_horario_tramos_hasta_valido", sql`${t.minutoHasta} between 1 and 1440`),
  check("empleado_horario_tramos_no_vacio", sql`${t.minutoDesde} <> ${t.minutoHasta}`),
  check("empleado_horario_tramos_un_padre", sql`num_nonnulls(${t.reglaId}, ${t.excepcionId}) = 1`),
  index("empleado_horario_tramos_regla_idx").on(t.reglaId),
  index("empleado_horario_tramos_excepcion_idx").on(t.excepcionId),
]);
