import { sql } from "drizzle-orm";
import { bigint, check, date, pgSequence, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { categorias } from "./categorias";
import { formasPago } from "./formasPago";
import { usuarios } from "./identidad";
import { empresas, unidadesNegocio } from "./organizacion";

export const numeroLegajo = pgSequence("empleados_legajo_seq");

export const empleados = pgTable("empleados", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  // TK-39: cada legajo pertenece a una empresa; las unicidades son por empresa.
  empresaId: bigint("empresa_id", { mode: "number" })
    .notNull()
    .references(() => empresas.id, { onDelete: "restrict" }),
  legajo: text("legajo").notNull().default(sql`nextval('public.empleados_legajo_seq')::text`),
  apellido: text("apellido").notNull(),
  nombres: text("nombres").notNull(),
  dni: text("dni").notNull(),
  cuitCuil: text("cuit_cuil"),
  fechaNacimiento: date("fecha_nacimiento"),
  calle: text("calle"),
  numero: text("numero"),
  pisoDepartamento: text("piso_departamento"),
  localidad: text("localidad"),
  provincia: text("provincia"),
  codigoPostal: text("codigo_postal"),
  telefono: text("telefono"),
  email: text("email"),
  banco: text("banco"),
  cbu: text("cbu"),
  aliasBancario: text("alias_bancario"),
  fechaIngreso: date("fecha_ingreso").notNull(),
  fechaEgreso: date("fecha_egreso"),
  // TK-77 · RN-LEG-02/03: registración ante ARCA y fin del período de prueba.
  registracionEstado: text("registracion_estado").notNull().default("PENDIENTE"),
  registracionConstancia: text("registracion_constancia"),
  registradaEn: timestamp("registrada_en", { withTimezone: true }),
  finPrueba: date("fin_prueba"),
  motivoEgreso: text("motivo_egreso"),
  formaPagoDefaultId: bigint("forma_pago_default_id", { mode: "number" }).notNull()
    .references(() => formasPago.id, { onDelete: "restrict" }),
  usuarioId: uuid("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
  observaciones: text("observaciones"),
}, (t) => [
  uniqueIndex("empleados_empresa_legajo_unico").on(t.empresaId, t.legajo),
  uniqueIndex("empleados_empresa_dni_unico").on(t.empresaId, t.dni),
  uniqueIndex("empleados_empresa_cuit_cuil_unico").on(t.empresaId, t.cuitCuil),
  uniqueIndex("empleados_empresa_usuario_unico").on(t.empresaId, t.usuarioId),
  check("empleados_dni_formato", sql`${t.dni} ~ '^[0-9]{8}$'`),
  check("empleados_cuit_cuil_formato", sql`${t.cuitCuil} ~ '^[0-9]{11}$'`),
  check("empleados_cbu_formato", sql`${t.cbu} ~ '^[0-9]{22}$'`),
  check("empleados_fecha_egreso_valida", sql`${t.fechaEgreso} > ${t.fechaIngreso}`),
]);

function columnasAsignacion() {
  return {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    empleadoId: bigint("empleado_id", { mode: "number" }).notNull().references(() => empleados.id, { onDelete: "cascade" }),
    vigenteDesde: date("vigente_desde").notNull(),
    vigenteHasta: date("vigente_hasta"),
    motivo: text("motivo"),
  };
}

export const empleadoUnidadNegocio = pgTable("empleado_unidad_negocio", {
  ...columnasAsignacion(),
  unidadNegocioId: bigint("unidad_negocio_id", { mode: "number" }).notNull()
    .references(() => unidadesNegocio.id, { onDelete: "restrict" }),
}, (t) => [
  uniqueIndex("empleado_unidad_negocio_unica_vigente").on(t.empleadoId).where(sql`${t.vigenteHasta} is null`),
  check("empleado_unidad_negocio_rango_valido", sql`${t.vigenteHasta} >= ${t.vigenteDesde}`),
]);

export const empleadoCategorias = pgTable("empleado_categorias", {
  ...columnasAsignacion(),
  categoriaId: bigint("categoria_id", { mode: "number" }).notNull()
    .references(() => categorias.id, { onDelete: "restrict" }),
}, (t) => [
  uniqueIndex("empleado_categorias_unica_vigente").on(t.empleadoId).where(sql`${t.vigenteHasta} is null`),
  check("empleado_categorias_rango_valido", sql`${t.vigenteHasta} >= ${t.vigenteDesde}`),
]);
