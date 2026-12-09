/** Años cumplidos al 31 de diciembre, a partir de una fecha de ingreso ISO. */
export function calcularAntiguedad(fechaIngreso: string, periodo: number): number {
  return periodo - Number(fechaIngreso.slice(0, 4));
}
