import { expect, it } from "vitest";
import { validarHorasTrabajadas } from "./HorasTrabajadas";

it.each([0, 1, 160, 167.5, 0.25])("RN-LIQ-03: acepta %s horas", (horas) => {
  expect(validarHorasTrabajadas(horas)).toBe(horas);
});

it.each([-1, -0.01, Number.NaN, Number.POSITIVE_INFINITY])("RN-LIQ-03: rechaza las horas inválidas %s", (horas) => {
  expect(() => validarHorasTrabajadas(horas))
    .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-INVALIDAS" }));
});

it("RN-LIQ-03: acepta hasta dos decimales y rechaza el resto", () => {
  expect(validarHorasTrabajadas(12.34)).toBe(12.34);
  expect(() => validarHorasTrabajadas(12.345))
    .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-INVALIDAS" }));
});
