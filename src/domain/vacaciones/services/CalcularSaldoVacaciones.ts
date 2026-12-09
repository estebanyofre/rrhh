import { calcularAntiguedad } from "./CalcularAntiguedad";
import {
  calcularDiasAnioCompleto,
  calcularDiasAnioParcial,
  type TramoEscalaAntiguedad,
} from "./CalcularDiasVacaciones";

export interface SaldoCalculado {
  readonly diasCorresponden: number;
  readonly aniosAntiguedad: number;
  readonly diasTrabajados: number;
}

/**
 * Calcula el saldo de un período vacacional a partir del período trabajado.
 * RN-VAC-03: año completo, días de la escala. RN-VAC-04: año parcial, un día
 * por cada veinte días trabajados. Devuelve `null` si el empleado no trabajó
 * ninguna parte del período.
 */
export function calcularSaldoVacaciones(
  fechaIngreso: string,
  fechaEgreso: string | null,
  periodo: number,
  escala: readonly TramoEscalaAntiguedad[],
): SaldoCalculado | null {
  const inicioPeriodo = `${periodo}-01-01`;
  const finPeriodo = `${periodo}-12-31`;

  if (fechaEgreso !== null && fechaEgreso < fechaIngreso) {
    throw new RangeError("La fecha de egreso no puede ser anterior a la de ingreso.");
  }
  if (fechaIngreso > finPeriodo) return null;
  if (fechaEgreso !== null && fechaEgreso < inicioPeriodo) return null;

  const desde = fechaIngreso > inicioPeriodo ? fechaIngreso : inicioPeriodo;
  const hasta = fechaEgreso !== null && fechaEgreso < finPeriodo ? fechaEgreso : finPeriodo;
  const diasTrabajados = diasCorridos(desde, hasta);
  const aniosAntiguedad = calcularAntiguedad(fechaIngreso, periodo);
  const anioCompleto = fechaIngreso <= inicioPeriodo && (fechaEgreso === null || fechaEgreso >= finPeriodo);

  return {
    diasCorresponden: anioCompleto
      ? calcularDiasAnioCompleto(fechaIngreso, periodo, escala)
      : calcularDiasAnioParcial(diasTrabajados),
    aniosAntiguedad,
    diasTrabajados,
  };
}

function diasCorridos(desde: string, hasta: string): number {
  const inicio = Date.parse(`${desde}T00:00:00Z`);
  const fin = Date.parse(`${hasta}T00:00:00Z`);
  if (Number.isNaN(inicio) || Number.isNaN(fin)) {
    throw new RangeError("La fecha debe tener el formato YYYY-MM-DD.");
  }
  return Math.floor((fin - inicio) / 86_400_000) + 1;
}
