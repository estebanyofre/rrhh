import { expect, it } from "vitest";
import { advertenciaAvisoVacaciones, diasCorridos, validarSolicitudVacaciones } from "./SolicitudVacaciones";

it.each([
  ["2027-01-05", "2027-01-05", 1],
  ["2027-01-05", "2027-01-14", 10],
  ["2027-02-26", "2027-03-02", 5],
] as const)("RN-VAC-07: del %s al %s hay %i días corridos, incluidas ambas fechas", (desde, hasta, dias) => {
  expect(diasCorridos(desde, hasta)).toBe(dias);
});

it("TK-71 · RN-VAC-06: un tramo de un día solo pasa con excepción documentada", () => {
  expect(() => validarSolicitudVacaciones({ desde: "2027-01-05", hasta: "2027-01-05", anioPeriodo: 2026, hoy: "2027-01-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-TRAMO-MENOR-A-SIETE" }));
  expect(validarSolicitudVacaciones({ desde: "2027-01-05", hasta: "2027-01-05", anioPeriodo: 2026, hoy: "2027-01-01", excepcion: "Mutuo acuerdo" }))
    .toBe(1);
});

it("RN-VAC-05: el período 2025 recién se puede pedir desde el 1.º de enero de 2026", () => {
  expect(validarSolicitudVacaciones({ desde: "2026-01-02", hasta: "2026-01-08", anioPeriodo: 2025, hoy: "2026-01-01" }))
    .toBe(7);
  expect(() => validarSolicitudVacaciones({ desde: "2025-12-29", hasta: "2026-01-02", anioPeriodo: 2025, hoy: "2025-12-31" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-PERIODO-NO-DISPONIBLE" }));
});

it("TK-71 · RN-VAC-05: el goce debe caer entre el 1 de octubre y el 30 de abril (art. 154)", () => {
  // Octubre y enero están dentro de la ventana del período 2025.
  expect(validarSolicitudVacaciones({ desde: "2025-10-01", hasta: "2025-10-07", anioPeriodo: 2025, hoy: "2026-01-01" })).toBe(7);
  expect(validarSolicitudVacaciones({ desde: "2026-01-05", hasta: "2026-01-11", anioPeriodo: 2025, hoy: "2026-01-01" })).toBe(7);
  // Mayo queda fuera: sin excepción se rechaza; con excepción documentada pasa.
  expect(() => validarSolicitudVacaciones({ desde: "2026-05-01", hasta: "2026-05-07", anioPeriodo: 2025, hoy: "2026-01-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-FUERA-DE-VENTANA" }));
  expect(validarSolicitudVacaciones({ desde: "2026-05-01", hasta: "2026-05-07", anioPeriodo: 2025, hoy: "2026-01-01", excepcion: "Convenio de la actividad" })).toBe(7);
});

it("TK-71 · RN-VAC-06: el tramo mínimo es de 7 días corridos (art. 154)", () => {
  expect(() => validarSolicitudVacaciones({ desde: "2026-01-05", hasta: "2026-01-10", anioPeriodo: 2025, hoy: "2026-01-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-TRAMO-MENOR-A-SIETE" }));
  expect(validarSolicitudVacaciones({ desde: "2026-01-05", hasta: "2026-01-11", anioPeriodo: 2025, hoy: "2026-01-01" })).toBe(7);
});

it("TK-71 · RN-VAC-17: el aviso menor a 30 días advierte; a 30 días no", () => {
  expect(advertenciaAvisoVacaciones("2026-02-01", "2026-01-02")).toBeNull();
  expect(advertenciaAvisoVacaciones("2026-02-01", "2026-01-03")).toBe("VAC-AVISO-MENOR-A-30-DIAS");
  expect(advertenciaAvisoVacaciones("2026-02-01", null)).toBeNull();
});

it("RN-VAC-05: el período en curso y uno futuro todavía no se pueden pedir", () => {
  expect(() => validarSolicitudVacaciones({ desde: "2026-07-01", hasta: "2026-07-03", anioPeriodo: 2026, hoy: "2026-06-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-PERIODO-NO-DISPONIBLE" }));
});

it("RN-VAC-06/07: rechaza un rango vacío o invertido", () => {
  expect(() => validarSolicitudVacaciones({ desde: "2026-01-10", hasta: "2026-01-09", anioPeriodo: 2025, hoy: "2026-06-01" }))
    .toThrow(expect.objectContaining({ codigo: "VAC-FECHAS-INVALIDAS" }));
});
