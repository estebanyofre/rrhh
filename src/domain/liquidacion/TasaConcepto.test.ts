import { expect, it } from "vitest";
import { validarTasaConcepto } from "./TasaConcepto";

it("RN-LIQ-04: acepta tasas enteras en milésimas de punto porcentual", () => {
  expect(validarTasaConcepto(11000, "2027-01-01")).toBe(11000);
  expect(validarTasaConcepto(0, "2027-01-01")).toBe(0);
  expect(validarTasaConcepto(100000, "2027-01-01")).toBe(100000);
  expect(validarTasaConcepto(10950, "2027-01-01")).toBe(10950);
});

it.each([-1, 100001, 10.95, Number.NaN, Number.POSITIVE_INFINITY])(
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
