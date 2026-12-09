import { expect, it } from "vitest";
import { calcularAntiguedad } from "./CalcularAntiguedad";

it.each([
  ["2020-12-31", 2025, 5],
  ["2021-01-01", 2025, 4],
  ["2025-12-31", 2025, 0],
] as const)("RN-VAC-02: ingreso %s, período %i, antigüedad al 31 de diciembre: %i años", (ingreso, periodo, anios) => {
  expect(calcularAntiguedad(ingreso, periodo)).toBe(anios);
});
