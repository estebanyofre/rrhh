import { expect, it } from "vitest";
import { diasCorridos, validarSolicitudVacaciones } from "./SolicitudVacaciones";

it.each([
  ["2027-01-05", "2027-01-05", 1],
  ["2027-01-05", "2027-01-14", 10],
  ["2027-02-26", "2027-03-02", 5],
] as const)("RN-VAC-07: del %s al %s hay %i días corridos, incluidas ambas fechas", (desde, hasta, dias) => {
  expect(diasCorridos(desde, hasta)).toBe(dias);
});

it("RN-VAC-06: un solo día es una solicitud válida", () => {
  expect(validarSolicitudVacaciones({ desde: "2027-01-05", hasta: "2027-01-05", anioPeriodo: 2026, hoy: "2027-01-01" }))
    .toBe(1);
});

it("RN-VAC-05: el período 2025 recién se puede pedir desde el 1.º de enero de 2026", () => {
  expect(validarSolicitudVacaciones({ desde: "2026-01-02", hasta: "2026-01-06", anioPeriodo: 2025, hoy: "2026-01-01" }))
    .toBe(5);
  expect(() => validarSolicitudVacaciones({ desde: "2025-12-29", hasta: "2026-01-02", anioPeriodo: 2025, hoy: "2025-12-31" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-PERIODO-NO-DISPONIBLE" }));
});

it("RN-VAC-05: el período en curso y uno futuro todavía no se pueden pedir", () => {
  expect(() => validarSolicitudVacaciones({ desde: "2026-07-01", hasta: "2026-07-03", anioPeriodo: 2026, hoy: "2026-06-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-PERIODO-NO-DISPONIBLE" }));
});

it("RN-VAC-06/07: rechaza un rango vacío o invertido", () => {
  expect(() => validarSolicitudVacaciones({ desde: "2026-01-10", hasta: "2026-01-09", anioPeriodo: 2025, hoy: "2026-06-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-FECHAS-INVALIDAS" }));
});
