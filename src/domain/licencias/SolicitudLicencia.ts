import { DomainError } from "@/domain/shared/DomainError";
import { diasCorridos } from "@/domain/vacaciones/services/SolicitudVacaciones";
import {
  puedeCancelarSolicitudPropia,
  seSolapan,
} from "@/domain/vacaciones/services/ResolverSolicitudVacaciones";

export interface RangoLicencia {
  readonly desde: string;
  readonly hasta: string;
}

export interface LicenciaExistente extends RangoLicencia {
  readonly estado: string;
}

/**
 * TK-73 · RN-LIC-02: valida el rango de la solicitud y devuelve los días
 * corridos. A diferencia de vacaciones no hay ventana de goce: la licencia
 * nace del hecho (nacimiento, enfermedad, examen) y la carga autorizada
 * puede ser retroactiva.
 */
export function validarSolicitudLicencia({ desde, hasta }: RangoLicencia & { readonly hoy: string }): number {
  let dias: number;
  try {
    dias = diasCorridos(desde, hasta);
  } catch {
    throw new DomainError("LIC-FECHAS-INVALIDAS");
  }
  if (dias < 1) throw new DomainError("LIC-FECHAS-INVALIDAS");
  return dias;
}

/** RN-LIC-02: una licencia activa es SOLICITADA o APROBADA; rechazadas y canceladas no bloquean. */
export function rangoSolapaLicenciaActiva(
  nueva: RangoLicencia,
  existentes: readonly LicenciaExistente[],
): boolean {
  return existentes.some(
    (existente) =>
      (existente.estado === "SOLICITADA" || existente.estado === "APROBADA") && seSolapan(nueva, existente),
  );
}

/**
 * TK-73 · RN-LIC-03: el tipo que exige certificado (p. ej. enfermedad
 * inculpable, art. 210) no se aprueba sin la constancia de presentación;
 * la revisión del documento es humana (RRHH), nunca automática.
 */
export function puedeAprobarseLicencia(exigeCertificado: boolean, certificadoPresentado: boolean): boolean {
  return !exigeCertificado || certificadoPresentado;
}

/** TK-73 · RN-LIC-05: misma regla de cancelación propia que las vacaciones (RN-VAC-11). */
export function puedeCancelarLicenciaPropia(estado: string, hoy: string, fechaDesde: string): boolean {
  return puedeCancelarSolicitudPropia(estado, hoy, fechaDesde);
}
