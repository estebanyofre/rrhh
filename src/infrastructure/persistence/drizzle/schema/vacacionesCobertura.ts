import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, pgTable, smallint, text, uniqueIndex } from "drizzle-orm/pg-core";
import { empresas } from "./organizacion";
import { empleados } from "./empleados";

/**
 * Grupos de cobertura de vacaciones (M3.1, UC-44 · RN-VAC-13): armados
 * manualmente por Admin/RRHH, nunca inferidos de la categoría. Cada grupo
 * define la cobertura mínima de integrantes disponibles por jornada
 * programada. La pertenencia es por legajo, sin duplicar por grupo.
 */
export const gruposVacacionales = pgTable("grupos_vacacionales", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  minimoPersonas: smallint("minimo_personas").notNull(),
  activo: boolean("activo").notNull().default(true),
}, (t) => [
  uniqueIndex("grupos_vacacionales_nombre_unico").on(t.empresaId, t.nombre),
  check("grupos_vacacionales_minimo_valido", sql`${t.minimoPersonas} >= 1 and ${t.minimoPersonas} <= 99`),
  check("grupos_vacacionales_nombre_no_vacio", sql`btrim(${t.nombre}) <> ''`),
  index("grupos_vacacionales_empresa_idx").on(t.empresaId, t.activo),
]);

export const miembrosGruposVacacionales = pgTable("miembros_grupo_vacacionales", {
  grupoId: bigint("grupo_id", { mode: "number" }).notNull()
    .references(() => gruposVacacionales.id, { onDelete: "cascade" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "cascade" }),
}, (t) => [
  index("miembros_grupo_vacacionales_grupo_idx").on(t.grupoId),
  uniqueIndex("miembros_grupo_vacacionales_unico").on(t.grupoId, t.empleadoId),
]);
