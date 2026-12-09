interface ImportesLinea {
  readonly remuneracionBruta: number;
  readonly descuentoFaltas: number;
  readonly totalAportes: number;
  readonly totalContribuciones: number;
  readonly totalAjustes: number;
  readonly netoRd: number;
  readonly parteMonotributo: number;
  readonly netoPagar: number;
  readonly costoLaboral: number;
}

/** RN-LIQ-18: los totales suman los importes de líneas ya redondeados en centavos. */
export function sumarTotalesPlanilla(lineas: readonly ImportesLinea[]) {
  const total = {
    remuneracionBruta: 0, descuentoFaltas: 0, aportes: 0, contribuciones: 0,
    ajustes: 0, netoRd: 0, monotributo: 0, netoPagar: 0, costoLaboral: 0,
  };
  const sumar = (a: number, b: number) => {
    if (!Number.isSafeInteger(b) || !Number.isSafeInteger(a + b)) {
      throw new RangeError("Los totales de la planilla exceden el rango entero seguro.");
    }
    return a + b;
  };
  for (const linea of lineas) {
    total.remuneracionBruta = sumar(total.remuneracionBruta, linea.remuneracionBruta);
    total.descuentoFaltas = sumar(total.descuentoFaltas, linea.descuentoFaltas);
    total.aportes = sumar(total.aportes, linea.totalAportes);
    total.contribuciones = sumar(total.contribuciones, linea.totalContribuciones);
    total.ajustes = sumar(total.ajustes, linea.totalAjustes);
    total.netoRd = sumar(total.netoRd, linea.netoRd);
    total.monotributo = sumar(total.monotributo, linea.parteMonotributo);
    total.netoPagar = sumar(total.netoPagar, linea.netoPagar);
    total.costoLaboral = sumar(total.costoLaboral, linea.costoLaboral);
  }
  return total;
}
