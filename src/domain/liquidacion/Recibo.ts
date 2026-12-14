import { DomainError } from "@/domain/shared/DomainError";

/**
 * TK-74 · RN-REC-01 (LCT art. 138): campos obligatorios del recibo. El neto
 * cero es un valor válido; solo la ausencia (null) cuenta como faltante.
 */
export interface CamposObligatoriosRecibo {
  readonly empleador: string | null;
  readonly empleadorCuit: string | null;
  readonly trabajador: string | null;
  readonly trabajadorCuit: string | null;
  readonly legajo: string | null;
  readonly categoria: string | null;
  readonly fechaPago: string | null;
  readonly neto: number | null;
}

const OBLIGATORIOS = [
  "empleador",
  "empleadorCuit",
  "trabajador",
  "trabajadorCuit",
  "legajo",
  "categoria",
  "fechaPago",
  "neto",
] as const;

export function camposObligatoriosFaltantes(campos: CamposObligatoriosRecibo): string[] {
  return OBLIGATORIOS.filter((campo) => {
    const valor = campos[campo];
    return valor === null || valor === undefined || (typeof valor === "string" && valor.trim() === "");
  });
}

/** RN-REC-01: sin el contenido completo no se emite ni se imprime el recibo. */
export function exigirContenidoRecibo(campos: CamposObligatoriosRecibo): void {
  const faltantes = camposObligatoriosFaltantes(campos);
  if (faltantes.length > 0) {
    throw new DomainError("REC-CONTENIDO-INCOMPLETO", { faltantes: faltantes.join(",") });
  }
}
