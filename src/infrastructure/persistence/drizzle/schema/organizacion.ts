import { bigint, boolean, check, pgTable, smallint, text, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { actualizadoEn, creadoEn } from "./comunes";

export const empresas = pgTable(
  "empresas",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    nombre: text("nombre").notNull(),
    razonSocial: text("razon_social"),
    cuit: text("cuit"),
    nombreFantasia: text("nombre_fantasia"),
    logoPath: text("logo_path"),
    // TK-39: suspender una empresa bloquea sus sesiones sin borrar datos.
    activa: boolean("activa").notNull().default(true),
    baseDiasMes: smallint("base_dias_mes").notNull().default(30),
    umbralGrupoKpi: smallint("umbral_grupo_kpi").notNull().default(3),
    umbralSancionesRiesgo: smallint("umbral_sanciones_riesgo").notNull().default(3),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check("empresas_base_dias_mes_rango", sql`${t.baseDiasMes} between 28 and 31`),
    check("empresas_umbral_grupo_kpi_rango", sql`${t.umbralGrupoKpi} between 1 and 100`),
    check("empresas_umbral_sanciones_riesgo_rango", sql`${t.umbralSancionesRiesgo} between 1 and 100`),
    check("empresas_cuit_formato", sql`${t.cuit} is null or ${t.cuit} ~ '^[0-9]{11}$'`),
  ],
);

export const unidadesNegocio = pgTable(
  "unidades_negocio",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    empresaId: bigint("empresa_id", { mode: "number" })
      .notNull()
      .references(() => empresas.id, { onDelete: "restrict" }),
    codigo: text("codigo").notNull(),
    nombre: text("nombre").notNull(),
    activa: boolean("activa").notNull().default(true),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    uniqueIndex("unidades_negocio_empresa_codigo_unico").on(t.empresaId, t.codigo),
    check("unidades_negocio_codigo_no_vacio", sql`${t.codigo} <> ''`),
    check("unidades_negocio_nombre_no_vacio", sql`${t.nombre} <> ''`),
  ],
);
