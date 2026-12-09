import { expect, it } from "vitest";
import { seleccionarFormaPagoLinea } from "./FormaPagoLinea";

const predeterminada = { id: 1, porcentajeRd: 10000, porcentajeMt: 0 };
const alternativa = { id: 2, porcentajeRd: 6000, porcentajeMt: 4000 };

it("RN-LIQ-08: usa la forma de pago predeterminada cuando no hay otra elegida", () => {
  expect(seleccionarFormaPagoLinea(predeterminada, null)).toEqual(predeterminada);
});

it("RN-LIQ-08: usa la forma de pago elegida para la línea", () => {
  expect(seleccionarFormaPagoLinea(predeterminada, alternativa)).toEqual(alternativa);
});

it.each([
  { id: 3, porcentajeRd: 5000, porcentajeMt: 4999 },
  { id: 3, porcentajeRd: -1, porcentajeMt: 10001 },
  { id: 3, porcentajeRd: 5000.5, porcentajeMt: 4999.5 },
])("RN-LIQ-02: rechaza porcentajes inválidos o que no suman 100 %", (forma) => {
  expect(() => seleccionarFormaPagoLinea(predeterminada, forma)).toThrow(RangeError);
});
