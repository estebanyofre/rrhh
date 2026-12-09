export interface DatosAlertasLiquidacion {
  readonly tieneCategoria: boolean;
  readonly tienePrecio: boolean;
  readonly modalidad: "MENSUAL" | "HORARIA" | null;
  /** Centésimas de hora; null indica que no existe carga. */
  readonly horas: number | null;
  /** Centésimas de punto porcentual. */
  readonly porcentajeRd: number;
  readonly tieneCuil: boolean;
  readonly tieneCuit: boolean;
  readonly tieneCbu: boolean;
  readonly tieneAlias: boolean;
  readonly faltasPendientes: boolean;
  readonly netoPagar: number;
  readonly bajaEnPeriodo: boolean;
  readonly precioCambioEnPeriodo: boolean;
}

/** RN-LIQ-19/20: informa todos los bloqueos y advertencias de una línea. */
export function evaluarAlertasLiquidacion(datos: DatosAlertasLiquidacion) {
  if (!Number.isSafeInteger(datos.porcentajeRd) || datos.porcentajeRd < 0 || datos.porcentajeRd > 10000 ||
      !Number.isSafeInteger(datos.netoPagar) ||
      (datos.horas !== null && (!Number.isSafeInteger(datos.horas) || datos.horas < 0))) {
    throw new RangeError("Los importes, porcentajes y horas deben ser enteros válidos.");
  }
  const bloqueos: string[] = [];
  const advertencias: string[] = [];
  if (!datos.tieneCategoria) bloqueos.push("SIN_CATEGORIA");
  if (!datos.tienePrecio) bloqueos.push("SIN_PRECIO");
  if (datos.modalidad === "HORARIA" && datos.horas === null) bloqueos.push("SIN_HORAS");
  if (datos.porcentajeRd > 0 && !datos.tieneCuil) bloqueos.push("SIN_CUIL");
  if (datos.porcentajeRd < 10000 && !datos.tieneCuit) bloqueos.push("SIN_CUIT");
  if (!datos.tieneCbu && !datos.tieneAlias) bloqueos.push("SIN_DATOS_PAGO");
  if (datos.faltasPendientes) bloqueos.push("FALTAS_PENDIENTES");
  if (datos.netoPagar < 0) advertencias.push("NETO_NEGATIVO");
  if (datos.bajaEnPeriodo) advertencias.push("BAJA_EN_PERIODO");
  if (datos.precioCambioEnPeriodo) advertencias.push("PRECIO_CAMBIO_EN_PERIODO");
  const estado = bloqueos.length ? "BLOQUEADA" : advertencias.length ? "ADVERTENCIA" : "OK";
  return { estado, bloqueos, advertencias };
}
