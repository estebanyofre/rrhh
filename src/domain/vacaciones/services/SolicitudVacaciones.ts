import { DomainError } from "@/domain/shared/DomainError";

/** Días corridos entre dos fechas ISO, incluidas ambas (RN-VAC-07). */
export function diasCorridos(desde: string, hasta: string): number {
  const inicio = Date.parse(`${desde}T00:00:00Z`);
  const fin = Date.parse(`${hasta}T00:00:00Z`);
  if (Number.isNaN(inicio) || Number.isNaN(fin)) {
    throw new DomainError("VAC-FECHAS-INVALIDAS");
  }
  return Math.floor((fin - inicio) / 86_400_000) + 1;
}

export interface DatosSolicitudValidacion {
  readonly desde: string;
  readonly hasta: string;
  readonly anioPeriodo: number;
  /** Fecha de negocio ISO (America/Argentina/Buenos_Aires). */
  readonly hoy: string;
  /**
   * TK-71 · RN-VAC-05/06: excepción documentada (mutuo acuerdo o convenio)
   * que habilita el goce fuera de ventana o un tramo menor a 7 días.
   */
  readonly excepcion?: string | null;
}

/**
 * Valida el pedido antes de guardarlo y devuelve los días corridos.
 * RN-VAC-05: el período se puede pedir desde el 1.º de enero del año siguiente
 * y el goce debe caer entre el 1 de octubre de ese año y el 30 de abril del
 * siguiente (art. 154), salvo excepción documentada.
 * RN-VAC-06/07: cada tramo dura al menos 7 días corridos (art. 154), salvo
 * excepción documentada; los días son corridos incluidas ambas fechas.
 */
export function validarSolicitudVacaciones(
  { desde, hasta, anioPeriodo, hoy, excepcion }: DatosSolicitudValidacion,
): number {
  const dias = diasCorridos(desde, hasta);
  if (dias < 1) throw new DomainError("VAC-FECHAS-INVALIDAS");
  if (hoy < `${anioPeriodo + 1}-01-01`) throw new DomainError("VAC-PERIODO-NO-DISPONIBLE");
  const conExcepcion = typeof excepcion === "string" && excepcion.trim() !== "";
  if (!conExcepcion && (desde < `${anioPeriodo}-10-01` || hasta > `${anioPeriodo + 1}-04-30`)) {
    throw new DomainError("VAC-FUERA-DE-VENTANA");
  }
  if (!conExcepcion && dias < 7) {
    throw new DomainError("VAC-TRAMO-MENOR-A-SIETE");
  }
  return dias;
}

/**
 * TK-71 · RN-VAC-17: la notificación escrita del inicio debe anticiparse al
 * menos 30 días (art. 154). Devuelve el código de advertencia, o null cuando
 * el aviso llega con 30 días o más (o no se registró aviso).
 */
export function advertenciaAvisoVacaciones(desde: string, avisoFecha: string | null): string | null {
  if (!avisoFecha) return null;
  if (diasCorridos(avisoFecha, desde) - 1 < 30) return "VAC-AVISO-MENOR-A-30-DIAS";
  return null;
}
