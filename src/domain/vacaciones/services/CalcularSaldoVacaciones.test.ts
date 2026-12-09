import { expect, it } from "vitest";
import { calcularSaldoVacaciones } from "./CalcularSaldoVacaciones";

const escala = [
  { aniosDesde: 0, aniosHasta: 4, dias: 14 },
  { aniosDesde: 5, aniosHasta: 9, dias: 21 },
  { aniosDesde: 10, aniosHasta: null, dias: 28 },
];

it("RN-VAC-03: un año completo usa los días de la escala para la antigüedad al 31 de diciembre", () => {
  expect(calcularSaldoVacaciones("2020-03-15", null, 2025, escala)).toEqual({
    diasCorresponden: 21,
    aniosAntiguedad: 5,
    diasTrabajados: 365,
  });
});

it("RN-VAC-03: el año completo incluye a quien ingresó el 1.º de enero y egresó el 31 de diciembre", () => {
  expect(calcularSaldoVacaciones("2025-01-01", "2025-12-31", 2025, escala)).toEqual({
    diasCorresponden: 14,
    aniosAntiguedad: 0,
    diasTrabajados: 365,
  });
});

it("RN-VAC-04: un ingreso a mitad de año genera un día por cada veinte días trabajados", () => {
  expect(calcularSaldoVacaciones("2025-07-01", null, 2025, escala)).toEqual({
    diasCorresponden: 9,
    aniosAntiguedad: 0,
    diasTrabajados: 184,
  });
});

it("RN-VAC-04: un egreso a mitad de año genera un día por cada veinte días trabajados", () => {
  expect(calcularSaldoVacaciones("2020-01-01", "2025-03-15", 2025, escala)).toEqual({
    diasCorresponden: 3,
    aniosAntiguedad: 5,
    diasTrabajados: 74,
  });
});

it("RN-VAC-04: un período trabajado entre dos fechas del mismo año cuenta los días corridos, incluidas ambas", () => {
  expect(calcularSaldoVacaciones("2025-03-01", "2025-06-30", 2025, escala)).toEqual({
    diasCorresponden: 6,
    aniosAntiguedad: 0,
    diasTrabajados: 122,
  });
});

it("RN-VAC-04: un solo día trabajado genera cero días de vacaciones", () => {
  expect(calcularSaldoVacaciones("2025-01-01", "2025-01-01", 2025, escala)).toEqual({
    diasCorresponden: 0,
    aniosAntiguedad: 0,
    diasTrabajados: 1,
  });
});

it("UC-23: no genera saldo para un empleado que no trabajó en el período", () => {
  expect(calcularSaldoVacaciones("2026-01-01", null, 2025, escala)).toBeNull();
  expect(calcularSaldoVacaciones("2020-01-01", "2024-12-31", 2025, escala)).toBeNull();
});

it("UC-23: rechaza un egreso anterior al ingreso", () => {
  expect(() => calcularSaldoVacaciones("2025-02-01", "2025-01-01", 2025, escala))
    .toThrow(RangeError);
});

it("RN-VAC-03: falla si la escala no cubre la antigüedad del año completo", () => {
  expect(() => calcularSaldoVacaciones("2000-01-01", null, 2025, [
    { aniosDesde: 0, aniosHasta: 4, dias: 14 },
  ])).toThrow(RangeError);
});
