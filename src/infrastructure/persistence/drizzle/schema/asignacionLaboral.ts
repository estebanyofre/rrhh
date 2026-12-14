import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { empresas } from "./organizacion";
import { actualizadoEn, creadoEn } from "./comunes";

/** TK-70 · UC-83 (RN-LAB-04): establecimientos de la empresa. */
export const establecimientos = pgTable("establecimientos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" })
    .notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  codigo: text("codigo").notNull(),
  nombre: text("nombre").notNull(),
  jurisdiccion: text("jurisdiccion"),
  activa: boolean("activa").notNull().default(true),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  uniqueIndex("establecimientos_empresa_codigo_unico").on(t.empresaId, t.codigo),
  check("establecimientos_codigo_no_vacio", sql`btrim(${t.codigo}) <> ''`),
  check("establecimientos_nombre_no_vacio", sql`btrim(${t.nombre}) <> ''`),
  check("establecimientos_jurisdiccion_no_vacia", sql`${t.jurisdiccion} is null or btrim(${t.jurisdiccion}) <> ''`),
]);

/** TK-70 · UC-82 (RN-LAB-01/02): asignación laboral histórica por legajo. */
export const empleadoAsignacionLaboral = pgTable("empleado_asignacion_laboral", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
  establecimientoId: bigint("establecimiento_id", { mode: "number" })
    .references(() => establecimientos.id, { onDelete: "restrict" }),
  regimen: text("regimen").notNull(),
  convenio: text("convenio"),
  fuente: text("fuente").notNull(),
  validadoPor: text("validado_por"),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  motivo: text("motivo"),
}, (t) => [
  uniqueIndex("empleado_asignacion_laboral_unica_vigente").on(t.empleadoId)
    .where(sql`${t.vigenteHasta} is null`),
  check("empleado_asignacion_laboral_regimen_no_vacio", sql`btrim(${t.regimen}) <> ''`),
  check("empleado_asignacion_laboral_fuente_no_vacia", sql`btrim(${t.fuente}) <> ''`),
  check("empleado_asignacion_laboral_rango_valido", sql`${t.vigenteHasta} >= ${t.vigenteDesde}`),
]);
