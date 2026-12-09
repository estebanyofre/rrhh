import { DomainError } from "@/domain/shared/DomainError";

/** RN-LIQ-03: las horas cargadas no son negativas y llevan hasta dos decimales. */
export function validarHorasTrabajadas(horas: number): number {
  if (!Number.isFinite(horas) || horas < 0 || Math.abs(horas * 100 - Math.round(horas * 100)) > 1e-9) {
    throw new DomainError("LIQ-HORAS-INVALIDAS");
  }
  return Math.round(horas * 100) / 100;
}
