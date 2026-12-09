import { calcularAntiguedad } from "./CalcularAntiguedad";

/** RN-VAC-04: un día de vacaciones por cada veinte días trabajados. */
export function calcularDiasAnioParcial(diasTrabajados: number): number {
  if (!Number.isSafeInteger(diasTrabajados) || diasTrabajados < 0) {
    throw new RangeError("Los días trabajados deben ser un entero no negativo.");
  }
  return Math.floor(diasTrabajados / 20);
}

export interface TramoEscalaAntiguedad {
  readonly aniosDesde: number;
  readonly aniosHasta: number | null;
  readonly dias: number;
}

/** Calcula los días para un período trabajado completo usando la escala vigente de la empresa. */
export function calcularDiasAnioCompleto(
  fechaIngreso: string,
  periodo: number,
  escala: readonly TramoEscalaAntiguedad[],
): number {
  const antiguedad = calcularAntiguedad(fechaIngreso, periodo);
  const tramo = escala.find(({ aniosDesde, aniosHasta }) =>
    antiguedad >= aniosDesde && (aniosHasta === null || antiguedad <= aniosHasta),
  );
  if (!tramo) throw new RangeError("La escala de antigüedad no cubre el período del empleado.");
  return tramo.dias;
}
