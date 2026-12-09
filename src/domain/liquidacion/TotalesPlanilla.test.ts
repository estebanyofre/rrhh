import { expect, it } from "vitest";
import { sumarTotalesPlanilla } from "./TotalesPlanilla";

it("RN-LIQ-18 y UC-30: suma los importes ya redondeados de las líneas", () => {
  expect(sumarTotalesPlanilla([
    {
      remuneracionBruta: 10001, descuentoFaltas: 1, totalAportes: 1001,
      totalContribuciones: 501, totalAjustes: -100, netoRd: 8899,
      parteMonotributo: 0, netoPagar: 8899, costoLaboral: 10401,
    },
    {
      remuneracionBruta: 20002, descuentoFaltas: 2, totalAportes: 2002,
      totalContribuciones: 1002, totalAjustes: 200, netoRd: 8198,
      parteMonotributo: 10000, netoPagar: 18198, costoLaboral: 21202,
    },
  ])).toEqual({
    remuneracionBruta: 30003, descuentoFaltas: 3, aportes: 3003,
    contribuciones: 1503, ajustes: 100, netoRd: 17097,
    monotributo: 10000, netoPagar: 27097, costoLaboral: 31603,
  });
});

it("UC-30: una planilla sin líneas tiene todos sus totales en cero", () => {
  expect(sumarTotalesPlanilla([])).toEqual({
    remuneracionBruta: 0, descuentoFaltas: 0, aportes: 0,
    contribuciones: 0, ajustes: 0, netoRd: 0,
    monotributo: 0, netoPagar: 0, costoLaboral: 0,
  });
});

it("RN-LIQ-18: no permite perder precisión al acumular líneas", () => {
  const linea = {
    remuneracionBruta: Number.MAX_SAFE_INTEGER, descuentoFaltas: 0, totalAportes: 0,
    totalContribuciones: 0, totalAjustes: 0, netoRd: 0,
    parteMonotributo: 0, netoPagar: 0, costoLaboral: 0,
  };
  expect(() => sumarTotalesPlanilla([linea, { ...linea, remuneracionBruta: 1 }])).toThrow(RangeError);
});
