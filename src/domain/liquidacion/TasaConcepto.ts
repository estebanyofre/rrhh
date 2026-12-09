import { DomainError } from "@/domain/shared/DomainError";

/**
 * RN-LIQ-04: la tasa es un entero entre 0 y 100000 milésimas de punto,
 * vigente desde el día 1 de un mes.
 */
export function validarTasaConcepto(tasa: number, vigenteDesde: string): number {
  if (!Number.isSafeInteger(tasa) || tasa < 0 || tasa > 100000) {
    throw new DomainError("LIQ-TASA-VALOR-INVALIDO");
  }
  const encontrado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(vigenteDesde);
  const mes = encontrado ? Number(encontrado[2]) : 0;
  const dia = encontrado ? Number(encontrado[3]) : 0;
  if (!encontrado || mes < 1 || mes > 12 || dia !== 1) {
    throw new DomainError("LIQ-TASA-VIGENCIA-INVALIDA");
  }
  return tasa;
}
