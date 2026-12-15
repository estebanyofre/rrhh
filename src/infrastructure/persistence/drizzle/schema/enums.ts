import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Tipos enumerados del DER (docs/03-der.md, sección 1). Se declaran acá para
 * que Drizzle los conozca antes de usarlos en las tablas de cada módulo.
 */
export const modalidadCategoria = pgEnum("modalidad_categoria", ["MENSUAL", "HORARIA"]);
export const estadoJustificacion = pgEnum("estado_justificacion", [
  "SIN_JUSTIFICAR",
  "PENDIENTE_REVISION",
  "JUSTIFICADA",
  "RECHAZADA",
]);
export const estadoSancion = pgEnum("estado_sancion", ["VIGENTE", "ANULADA"]);
export const estadoSolicitud = pgEnum("estado_solicitud", [
  "SOLICITADA",
  "APROBADA",
  "RECHAZADA",
  "CANCELADA",
]);
export const estadoPlanilla = pgEnum("estado_planilla", ["BORRADOR", "ENVIADA_A_FINANZAS", "PAGADA"]);
export const estadoLinea = pgEnum("estado_linea", ["OK", "ADVERTENCIA", "BLOQUEADA"]);
export const tipoConcepto = pgEnum("tipo_concepto", ["APORTE", "CONTRIBUCION", "BONIFICACION", "DESCUENTO"]);
export const tipoAlcanceConcepto = pgEnum("tipo_alcance_concepto", ["EMPLEADO", "CATEGORIA"]);
export const tipoEtapaConcepto = pgEnum("tipo_etapa_concepto", ["BRUTO", "NETO"]);
export const tipoBaseConcepto = pgEnum("tipo_base_concepto", ["BRUTO_SIN_FALTAS", "BRUTO_CON_FALTAS", "SALARIO_BASICO"]);
export const tipoFormaConcepto = pgEnum("tipo_forma_concepto", ["FIJO", "PORCENTAJE"]);
export const tipoDetalle = pgEnum("tipo_detalle", ["APORTE", "CONTRIBUCION", "BONIFICACION", "DESCUENTO"]);
export const tipoReglaHorario = pgEnum("horario_regla_tipo", ["SEMANAL", "MENSUAL"]);
export const modoHorasAdicionales = pgEnum("horas_adicionales_modo", ["MINUTOS", "TRAMO"]);
export const tipoRecargoHoras = pgEnum("recargo_horas_tipo", ["HABIL", "SABADO", "DOMINGO", "FERIADO"]);
/** TK-68: el tipo de día en el calendario por empresa. */
export const tipoCalendario = pgEnum("calendario_tipo", ["FERIADO_NACIONAL", "DIA_NO_LABORABLE"]);
/** TK-67: el criterio de horas extra por categoría, diario o mensual. */
export const horasExtraAlcance = pgEnum("horas_extra_alcance", ["DIARIO", "MENSUAL"]);
/** TK-103 · UC-101: el caso del pago de un día especial. */
export const diaEspecialCaso = pgEnum("dia_especial_caso", [
  "FERIADO_TRABAJADO",
  "FERIADO_NO_TRABAJADO",
  "NO_LABORABLE_TRABAJADO",
  "NO_LABORABLE_NO_TRABAJADO",
]);
export const origenHoras = pgEnum("origen_horas", ["HORARIO", "MANUAL"]);
/** M4.2 · UC-46: el estado de la propuesta de presentismo en el borrador. */
export const presentismoEstado = pgEnum("presentismo_estado", ["PENDIENTE", "APLICADO", "DESCARTADO"]);
export const articuloUnidadMedida = pgEnum("articulo_unidad_medida", ["UNIDADES", "PARES"]);
export const articuloSeguimiento = pgEnum("articulo_seguimiento", ["CANTIDAD", "UNIDAD"]);
export const equipoEstado = pgEnum("equipo_estado", ["DISPONIBLE", "ASIGNADO", "NO_APTO", "BAJA"]);
export const entregaTipo = pgEnum("entrega_tipo", ["INICIAL", "RENOVACION_PROGRAMADA", "REEMPLAZO_ANTICIPADO"]);
export const stockMovimientoTipo = pgEnum("stock_movimiento_tipo", ["INGRESO", "AJUSTE", "TRASLADO_SALIDA", "TRASLADO_ENTRADA", "ENTREGA", "DEVOLUCION"]);
export const devolucionEstado = pgEnum("devolucion_estado", ["APTA", "DANADA", "PERDIDA_ROBO"]);
/** TK-39: el estado de la membresia de un usuario en una empresa. */
export const estadoMembresia = pgEnum("estado_membresia", ["PENDIENTE", "ACTIVA", "RECHAZADA"]);
