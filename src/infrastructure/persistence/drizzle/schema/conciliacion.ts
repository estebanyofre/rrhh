import { sql } from "drizzle-orm";
import {
  bigint, check, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { empresas } from "./organizacion";
import { periodosLiquidacion } from "./liquidacion";
import { usuarios } from "./identidad";

/** TK-76 · RN-CON-01: versión exportada por período con su huella. */
export const exportacionesEstudio = pgTable("exportaciones_estudio", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  periodoId: bigint("periodo_id", { mode: "number" }).notNull()
    .references(() => periodosLiquidacion.id, { onDelete: "restrict" }),
  version: integer("version").notNull(),
  huella: text("huella").notNull(),
  resumen: jsonb("resumen").notNull().default({}),
  generadoPor: uuid("generado_por").references(() => usuarios.id),
  generadoEn: timestamp("generado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("exportaciones_estudio_version_positiva", sql`${t.version} >= 1`),
  uniqueIndex("exportaciones_estudio_periodo_version_unica").on(t.periodoId, t.version),
]);

/** TK-76 · RN-CON-02: archivo importado, único por huella en la empresa. */
export const importacionesEstudio = pgTable("importaciones_estudio", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  periodoId: bigint("periodo_id", { mode: "number" }).notNull()
    .references(() => periodosLiquidacion.id, { onDelete: "restrict" }),
  archivoHuella: text("archivo_huella").notNull(),
  filas: integer("filas").notNull(),
  importadoPor: uuid("importado_por").references(() => usuarios.id),
  importadoEn: timestamp("importado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("importaciones_estudio_huella_unica").on(t.empresaId, t.archivoHuella),
]);

/** TK-76 · RN-CON-02/03: resultado por legajo con su diferencia contra el sistema. */
export const resultadosImportados = pgTable("resultados_importados", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  importacionId: bigint("importacion_id", { mode: "number" }).notNull()
    .references(() => importacionesEstudio.id, { onDelete: "restrict" }),
  legajo: text("legajo").notNull(),
  netoOficial: bigint("neto_oficial", { mode: "number" }).notNull(),
  aportesOficial: bigint("aportes_oficial", { mode: "number" }),
  estado: text("estado").notNull(),
  constanciaNumero: text("constancia_numero"),
  observacion: text("observacion"),
  diferencia: bigint("diferencia", { mode: "number" }).notNull(),
}, (t) => [
  check("resultados_importados_estado_valido", sql`${t.estado} in ('OK', 'RECHAZADO', 'DIFERENCIA')`),
  uniqueIndex("resultados_importados_legajo_unico").on(t.importacionId, t.legajo),
]);

/** TK-76 · RN-CON-04: corrección registrada sin tocar la planilla pagada. */
export const rectificativasConciliacion = pgTable("rectificativas_conciliacion", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  resultadoId: bigint("resultado_id", { mode: "number" }).notNull()
    .references(() => resultadosImportados.id, { onDelete: "restrict" }),
  importe: bigint("importe", { mode: "number" }).notNull(),
  motivo: text("motivo").notNull(),
  registradoPor: uuid("registrado_por").references(() => usuarios.id),
  registradoEn: timestamp("registrado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("rectificativas_importe_no_cero", sql`${t.importe} <> 0`),
  check("rectificativas_motivo_no_vacio", sql`btrim(${t.motivo}) <> ''`),
]);
