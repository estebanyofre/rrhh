import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, jsonb, numeric, pgTable, smallint, text, uniqueIndex } from "drizzle-orm/pg-core";
import { categorias, categoriaPrecios } from "./categorias";
import { conceptos, conceptosValores } from "./conceptos";
import { empleados } from "./empleados";
import { estadoLinea, modalidadCategoria, tipoBaseConcepto, tipoDetalle, tipoEtapaConcepto, tipoFormaConcepto } from "./enums";
import { formasPago } from "./formasPago";
import { planillas } from "./liquidacion";
import { unidadesNegocio } from "./organizacion";

export const lineasPlanilla = pgTable("lineas_planilla", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  planillaId: bigint("planilla_id", { mode: "number" }).notNull().references(() => planillas.id, { onDelete: "cascade" }),
  empleadoId: bigint("empleado_id", { mode: "number" }).notNull().references(() => empleados.id, { onDelete: "restrict" }),
  legajo: text("legajo").notNull(),
  nombreCompleto: text("nombre_completo").notNull(),
  cuitCuil: text("cuit_cuil"),
  cbu: text("cbu"),
  aliasBancario: text("alias_bancario"),
  unidadNegocioId: bigint("unidad_negocio_id", { mode: "number" }).notNull()
    .references(() => unidadesNegocio.id, { onDelete: "restrict" }),
  unidadNegocioNombre: text("unidad_negocio_nombre").notNull(),
  categoriaId: bigint("categoria_id", { mode: "number" }).references(() => categorias.id, { onDelete: "restrict" }),
  categoriaNombre: text("categoria_nombre"),
  modalidad: modalidadCategoria("modalidad"),
  categoriaPrecioId: bigint("categoria_precio_id", { mode: "number" }).references(() => categoriaPrecios.id, { onDelete: "restrict" }),
  importeUnitario: numeric("importe_unitario", { precision: 12, scale: 2 }),
  formaPagoId: bigint("forma_pago_id", { mode: "number" }).notNull().references(() => formasPago.id, { onDelete: "restrict" }),
  formaPagoElegida: boolean("forma_pago_elegida").notNull().default(false),
  porcentajeRd: numeric("porcentaje_rd", { precision: 5, scale: 2 }).notNull(),
  porcentajeMt: numeric("porcentaje_mt", { precision: 5, scale: 2 }).notNull(),
  diasPeriodo: smallint("dias_periodo").notNull(),
  diasConActividad: smallint("dias_con_actividad").notNull(),
  diasFalta: smallint("dias_falta").notNull().default(0),
  horas: numeric("horas", { precision: 8, scale: 2 }),
  remuneracionBruta: numeric("remuneracion_bruta", { precision: 12, scale: 2 }),
  descuentoFaltas: numeric("descuento_faltas", { precision: 12, scale: 2 }),
  baseCalculo: numeric("base_calculo", { precision: 12, scale: 2 }),
  baseRelacionDependencia: numeric("base_relacion_dependencia", { precision: 12, scale: 2 }),
  baseMonotributo: numeric("base_monotributo", { precision: 12, scale: 2 }),
  totalAportes: numeric("total_aportes", { precision: 12, scale: 2 }),
  totalContribuciones: numeric("total_contribuciones", { precision: 12, scale: 2 }),
  totalAjustes: numeric("total_ajustes", { precision: 12, scale: 2 }).notNull().default("0"),
  netoRelacionDependencia: numeric("neto_relacion_dependencia", { precision: 12, scale: 2 }),
  montoMonotributo: numeric("monto_monotributo", { precision: 12, scale: 2 }),
  netoPagar: numeric("neto_pagar", { precision: 12, scale: 2 }),
  costoLaboral: numeric("costo_laboral", { precision: 12, scale: 2 }),
  estado: estadoLinea("estado").notNull().default("OK"),
  alertas: jsonb("alertas").notNull().default(sql`'[]'::jsonb`),
}, (t) => [
  uniqueIndex("lineas_planilla_planilla_empleado_unico").on(t.planillaId, t.empleadoId),
  index("lineas_planilla_empleado").on(t.empleadoId),
  index("lineas_planilla_unidad").on(t.unidadNegocioId),
  index("lineas_planilla_categoria").on(t.categoriaId),
  index("lineas_planilla_precio").on(t.categoriaPrecioId),
  check("lineas_planilla_porcentajes", sql`${t.porcentajeRd} between 0 and 100 and ${t.porcentajeMt} between 0 and 100 and ${t.porcentajeRd} + ${t.porcentajeMt} = 100`),
  check("lineas_planilla_datos_completos", sql`${t.estado} = 'BLOQUEADA' or (
    ${t.categoriaId} is not null and ${t.categoriaNombre} is not null and ${t.modalidad} is not null and
    ${t.categoriaPrecioId} is not null and ${t.importeUnitario} is not null and
    ${t.remuneracionBruta} is not null and ${t.descuentoFaltas} is not null and ${t.baseCalculo} is not null and
    ${t.baseRelacionDependencia} is not null and ${t.baseMonotributo} is not null and
    ${t.totalAportes} is not null and ${t.totalContribuciones} is not null and
    ${t.netoRelacionDependencia} is not null and ${t.montoMonotributo} is not null and
    ${t.netoPagar} is not null and ${t.costoLaboral} is not null)`),
]);

export const lineasConceptos = pgTable("lineas_conceptos", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  lineaPlanillaId: bigint("linea_planilla_id", { mode: "number" }).notNull().references(() => lineasPlanilla.id, { onDelete: "cascade" }),
  conceptoId: bigint("concepto_id", { mode: "number" }).references(() => conceptos.id, { onDelete: "restrict" }),
  conceptoValorId: bigint("concepto_valor_id", { mode: "number" }).references(() => conceptosValores.id, { onDelete: "restrict" }),
  tipo: tipoDetalle("tipo").notNull(),
  descripcion: text("descripcion").notNull(),
  base: numeric("base", { precision: 12, scale: 2 }),
  tasa: numeric("tasa", { precision: 6, scale: 3 }),
  importe: numeric("importe", { precision: 12, scale: 2 }).notNull(),
  orden: smallint("orden").notNull().default(0),
  /** M4.1 · RN-LIQ-37: la línea pagada congela la regla usada. */
  etapa: tipoEtapaConcepto("etapa"),
  reglaBase: tipoBaseConcepto("regla_base"),
  forma: tipoFormaConcepto("forma"),
  vigenciaUsada: date("vigencia_usada"),
}, (t) => [
  index("lineas_conceptos_linea").on(t.lineaPlanillaId),
  check("lineas_conceptos_importe_positivo", sql`${t.importe} > 0 and ${t.importe} <> 'NaN'::numeric`),
  check("lineas_conceptos_congelado_coherente", sql`(${t.etapa} is null
    or (${t.reglaBase} is not null and ${t.forma} is not null and ${t.vigenciaUsada} is not null))`),
  check("lineas_conceptos_configurable_congelado", sql`(${t.tipo} not in ('BONIFICACION', 'DESCUENTO')
    or ${t.conceptoId} is null or ${t.etapa} is not null)`),
  check("lineas_conceptos_tipo_calculo", sql`(${t.tipo} not in ('APORTE', 'CONTRIBUCION')
    or (${t.base} is not null and ${t.tasa} is not null))`),
]);
