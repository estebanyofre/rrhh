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
}

/**
 * Valida el pedido antes de guardarlo y devuelve los días corridos.
 * RN-VAC-05: el período se puede pedir desde el 1.º de enero del año siguiente.
 * RN-VAC-06/07: al menos un día, corridos incluidas ambas fechas.
 */
export function validarSolicitudVacaciones({ desde, hasta, anioPeriodo, hoy }: DatosSolicitudValidacion): number {
  const dias = diasCorridos(desde, hasta);
  if (dias < 1) throw new DomainError("VAC-FECHAS-INVALIDAS");
  if (hoy < `${anioPeriodo + 1}-01-01`) throw new DomainError("VAC-PERIODO-NO-DISPONIBLE");
  return dias;
}
