export interface FormaPagoLinea {
  readonly id: number;
  /** Porcentajes en centésimas de punto: 100 % es 10000. */
  readonly porcentajeRd: number;
  readonly porcentajeMt: number;
}

/** RN-LIQ-02/08: elige la forma de la línea o la predeterminada del empleado. */
export function seleccionarFormaPagoLinea(
  predeterminada: FormaPagoLinea,
  elegida: FormaPagoLinea | null,
): FormaPagoLinea {
  const forma = elegida ?? predeterminada;
  if (!Number.isSafeInteger(forma.id) || forma.id <= 0 ||
      !Number.isSafeInteger(forma.porcentajeRd) || !Number.isSafeInteger(forma.porcentajeMt) ||
      forma.porcentajeRd < 0 || forma.porcentajeMt < 0 ||
      forma.porcentajeRd > 10000 || forma.porcentajeMt > 10000 ||
      forma.porcentajeRd + forma.porcentajeMt !== 10000) {
    throw new RangeError("La forma de pago debe repartir el 100 % en porcentajes enteros válidos.");
  }
  return { id: forma.id, porcentajeRd: forma.porcentajeRd, porcentajeMt: forma.porcentajeMt };
}
