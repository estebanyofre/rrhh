export interface RangoFechas {
  readonly desde: string;
  readonly hasta: string;
}

/** RN-VAC-08: días que quedan de un saldo después de las solicitudes aprobadas. */
export function saldoDisponible(diasCorresponden: number, diasAprobados: number): number {
  return Math.max(diasCorresponden - diasAprobados, 0);
}

/** RN-VAC-09: dos rangos de fechas se solapan si comparten al menos un día. */
export function seSolapan(a: RangoFechas, b: RangoFechas): boolean {
  return a.desde <= b.hasta && b.desde <= a.hasta;
}

/**
 * RN-VAC-11: el propio empleado cancela una solicitud solicitada en cualquier
 * momento y una aprobada solo antes de su fecha de inicio.
 */
export function puedeCancelarSolicitudPropia(estado: string, hoy: string, fechaDesde: string): boolean {
  if (estado === "SOLICITADA") return true;
  if (estado === "APROBADA") return hoy < fechaDesde;
  return false;
}
