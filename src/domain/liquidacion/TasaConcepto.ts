import { DomainError } from "@/domain/shared/DomainError";

/**
 * RN-LIQ-04: la tasa es un porcentaje entre 0 y 100 con hasta tres decimales,
 * vigente desde el día 1 de un mes. Devuelve la tasa normalizada.
 */
export function validarTasaConcepto(tasa: number, vigenteDesde: string): number {
  if (!Number.isFinite(tasa) || tasa < 0 || tasa > 100
    || Math.abs(tasa * 1000 - Math.round(tasa * 1000)) > 1e-9) {
    throw new DomainError("LIQ-TASA-VALOR-INVALIDO");
  }
  const encontrado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(vigenteDesde);
  const mes = encontrado ? Number(encontrado[2]) : 0;
  const dia = encontrado ? Number(encontrado[3]) : 0;
  if (!encontrado || mes < 1 || mes > 12 || dia !== 1) {
    throw new DomainError("LIQ-TASA-VIGENCIA-INVALIDA");
  }
  return Math.round(tasa * 1000) / 1000;
}
