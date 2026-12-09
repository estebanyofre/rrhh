import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/** RN-LIQ-05: la advertencia no impide registrar una tasa retroactiva. */
export function esTasaRetroactiva(vigenteDesde: string, ultimoDiaPagado: string | null): boolean {
  if (!esFechaCalendarioValida(vigenteDesde) ||
      (ultimoDiaPagado !== null && !esFechaCalendarioValida(ultimoDiaPagado))) {
    throw new RangeError("Las fechas deben ser fechas calendario válidas.");
  }
  return ultimoDiaPagado !== null && vigenteDesde < ultimoDiaPagado;
}
