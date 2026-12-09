import { expect, it } from "vitest";
import { calcularDiasAnioCompleto, calcularDiasAnioParcial } from "./CalcularDiasVacaciones";

const escala = [
  { aniosDesde: 0, aniosHasta: 4, dias: 14 },
  { aniosDesde: 5, aniosHasta: 9, dias: 21 },
  { aniosDesde: 10, aniosHasta: 19, dias: 28 },
  { aniosDesde: 20, aniosHasta: null, dias: 35 },
];

it.each([
  [0, 0],
  [19, 0],
  [20, 1],
  [39, 1],
  [40, 2],
  [219, 10],
] as const)("RN-VAC-04: %i días trabajados en un año parcial generan %i días de vacaciones", (trabajados, dias) => {
  expect(calcularDiasAnioParcial(trabajados)).toBe(dias);
});

it.each([
  ["2025-01-01", 14],
  ["2021-01-01", 14],
  ["2020-12-31", 21],
  ["2016-01-01", 21],
  ["2015-12-31", 28],
  ["2006-01-01", 28],
  ["2005-12-31", 35],
  ["1990-01-01", 35],
] as const)("RN-VAC-03: para el ingreso %s corresponden %i días por 2025 completo", (ingreso, dias) => {
  expect(calcularDiasAnioCompleto(ingreso, 2025, escala)).toBe(dias);
});

it("RN-VAC-03: toma los días de la escala de la empresa", () => {
  expect(calcularDiasAnioCompleto("2020-12-31", 2025, [
    { aniosDesde: 0, aniosHasta: null, dias: 25 },
  ])).toBe(25);
});
