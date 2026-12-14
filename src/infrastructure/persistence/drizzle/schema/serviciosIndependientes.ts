import { sql } from "drizzle-orm";
import {
  bigint, check, date, index, pgTable, text, timestamp, uuid,
} from "drizzle-orm/pg-core";
import { empleados } from "./empleados";
import { empresas } from "./organizacion";
import { usuarios } from "./identidad";

/** TK-75 · RN-MIX-01: validación vigente del servicio independiente por legajo. */
export const validacionesServicioIndependiente = pgTable("validaciones_servicio_independiente", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  vigenteDesde: date("vigente_desde").notNull(),
  vigenteHasta: date("vigente_hasta"),
  fuente: text("fuente").notNull(),
  validadoPor: text("validado_por"),
  motivo: text("motivo"),
  registradoPor: uuid("registrado_por").references(() => usuarios.id),
  registradoEn: timestamp("registrado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("validaciones_servicio_fuente_no_vacia", sql`btrim(${t.fuente}) <> ''`),
  check("validaciones_servicio_rango_valido", sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`),
  index("validaciones_servicio_empleado_idx").on(t.empleadoId),
]);

/** TK-75 · RN-MIX-03: pago del circuito separado, con comprobante e importe en centavos. */
export const pagosServicioIndependiente = pgTable("pagos_servicio_independiente", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  empresaId: bigint("empresa_id", { mode: "number" }).notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull()
    .references(() => empleados.id, { onDelete: "restrict" }),
  fecha: date("fecha").notNull(),
  importe: bigint("importe", { mode: "number" }).notNull(),
  comprobanteTipo: text("comprobante_tipo").notNull(),
  comprobanteNumero: text("comprobante_numero").notNull(),
  concepto: text("concepto").notNull(),
  registradoPor: uuid("registrado_por").references(() => usuarios.id),
  registradoEn: timestamp("registrado_en", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("pagos_servicio_importe_positivo", sql`${t.importe} > 0`),
  check("pagos_servicio_tipo_no_vacio", sql`btrim(${t.comprobanteTipo}) <> ''`),
  check("pagos_servicio_numero_no_vacio", sql`btrim(${t.comprobanteNumero}) <> ''`),
  check("pagos_servicio_concepto_no_vacio", sql`btrim(${t.concepto}) <> ''`),
  index("pagos_servicio_empresa_fecha_idx").on(t.empresaId, t.fecha),
]);
