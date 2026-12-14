import { DomainError } from "@/domain/shared/DomainError";

/**
 * TK-70 · RN-LAB-01/02/03: vigencia de la asignación laboral de un legajo.
 * Las fechas son calendario ISO `YYYY-MM-DD`, sin hora ni zona.
 */
export interface VigenciaLaboral {
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

export interface CierreAsignacionLaboral {
  /** Fecha en que termina la asignación abierta, o null si no había ninguna. */
  readonly cierraHasta: string | null;
  readonly desde: string;
}

/** RN-LAB-02: una nueva asignación cierra la abierta el día previo a su inicio. */
export function calcularCierreAsignacionLaboral(
  abierta: { readonly vigenteDesde: string } | null,
  inicio: string,
): CierreAsignacionLaboral {
  if (!abierta) return { cierraHasta: null, desde: inicio };
  if (inicio <= abierta.vigenteDesde) {
    throw new DomainError("EMP-VIGENCIA-SOLAPADA");
  }
  const fecha = new Date(`${inicio}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() - 1);
  return { cierraHasta: fecha.toISOString().slice(0, 10), desde: inicio };
}

/**
 * RN-LAB-03: sin asignación vigente el legajo sigue operable y solo se avisa.
 * Devuelve el código de advertencia, o null cuando alguna vigencia cubre la fecha.
 */
export function advertenciaAsignacionLaboral(
  asignaciones: readonly VigenciaLaboral[],
  fecha: string,
): string | null {
  const cubre = asignaciones.some(
    ({ vigenteDesde, vigenteHasta }) => vigenteDesde <= fecha && (vigenteHasta === null || vigenteHasta >= fecha),
  );
  return cubre ? null : "SIN_ASIGNACION_LABORAL";
}
