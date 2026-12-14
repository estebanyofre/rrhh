import { DomainError } from "@/domain/shared/DomainError";
import type { FormaPagoLinea } from "./FormaPagoLinea";

/**
 * TK-75 · RN-MIX-02: la parte monotributista de una línea nueva solo se
 * genera con una validación de servicio independiente vigente registrada
 * (RRHH con fuente del estudio). La dependencia pura nunca la exige.
 */
export function formaRequiereValidacion(forma: FormaPagoLinea): boolean {
  return forma.porcentajeMt > 0;
}

export function exigirValidacionServicioIndependiente(forma: FormaPagoLinea, validado: boolean): void {
  if (formaRequiereValidacion(forma) && !validado) {
    throw new DomainError("MIX-FORMA-SIN-VALIDACION", { formaPagoId: forma.id });
  }
}

/** TK-75 · RN-MIX-04: forma con parte monotributista sin validar (advertencia visible, sin reclasificar). */
export function esCasoDudosoReparto(forma: FormaPagoLinea, validado: boolean): boolean {
  return formaRequiereValidacion(forma) && !validado;
}
