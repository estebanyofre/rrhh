import { expect, it } from "vitest";
import { validarTasaConcepto } from "./TasaConcepto";

it("RN-LIQ-04: acepta una tasa entre 0 y 100 con hasta tres decimales", () => {
  expect(validarTasaConcepto(11, "2027-01-01")).toBe(11);
  expect(validarTasaConcepto(0, "2027-01-01")).toBe(0);
  expect(validarTasaConcepto(100, "2027-01-01")).toBe(100);
  expect(validarTasaConcepto(10.95, "2027-01-01")).toBe(10.95);
  expect(validarTasaConcepto(3.001, "2027-01-01")).toBeCloseTo(3.001);
});

it.each([-0.5, 100.001, Number.NaN, Number.POSITIVE_INFINITY])(
  "RN-LIQ-04: rechaza la tasa inválida %s",
  (tasa) => {
    expect(() => validarTasaConcepto(tasa, "2027-01-01"))
      .toThrow(expect.objectContaining({ codigo: "LIQ-TASA-VALOR-INVALIDO" }));
  },
);

it("RN-LIQ-04: la vigencia empieza el día 1 de un mes", () => {
  expect(() => validarTasaConcepto(11, "2027-01-15"))
    .toThrow(expect.objectContaining({ codigo: "LIQ-TASA-VIGENCIA-INVALIDA" }));
  expect(() => validarTasaConcepto(11, "2027-13-01"))
    .toThrow(expect.objectContaining({ codigo: "LIQ-TASA-VIGENCIA-INVALIDA" }));
});
