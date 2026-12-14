import { describe, expect, it } from "vitest";
import {
  puedeAprobarseLicencia,
  puedeCancelarLicenciaPropia,
  rangoSolapaLicenciaActiva,
  validarSolicitudLicencia,
} from "./SolicitudLicencia";

describe("TK-73 · RN-LIC-02: la solicitud valida el rango de fechas", () => {
  it("devuelve los días corridos entre ambas fechas inclusive", () => {
    expect(validarSolicitudLicencia({ desde: "2026-03-02", hasta: "2026-03-04", hoy: "2026-03-01" })).toBe(3);
  });

  it("rechaza un rango inválido o invertido", () => {
    expect(() => validarSolicitudLicencia({ desde: "2026-03-04", hasta: "2026-03-02", hoy: "2026-03-01" }))
      .toThrow(expect.objectContaining({ codigo: "LIC-FECHAS-INVALIDAS" }));
    expect(() => validarSolicitudLicencia({ desde: "02/03/2026", hasta: "2026-03-04", hoy: "2026-03-01" }))
      .toThrow(expect.objectContaining({ codigo: "LIC-FECHAS-INVALIDAS" }));
  });

  it("permite registrar una licencia ya iniciada (carga autorizada retroactiva, p. ej. enfermedad)", () => {
    expect(validarSolicitudLicencia({ desde: "2026-02-20", hasta: "2026-02-22", hoy: "2026-03-01" })).toBe(3);
  });
});

describe("TK-73 · RN-LIC-02: el solapamiento con licencias activas bloquea", () => {
  const existentes = [
    { desde: "2026-03-10", hasta: "2026-03-12", estado: "APROBADA" },
    { desde: "2026-03-20", hasta: "2026-03-21", estado: "SOLICITADA" },
    { desde: "2026-04-01", hasta: "2026-04-03", estado: "RECHAZADA" },
    { desde: "2026-04-10", hasta: "2026-04-11", estado: "CANCELADA" },
  ];

  it("detecta solapamiento con una aprobada y con una solicitada", () => {
    expect(rangoSolapaLicenciaActiva({ desde: "2026-03-12", hasta: "2026-03-15" }, existentes)).toBe(true);
    expect(rangoSolapaLicenciaActiva({ desde: "2026-03-19", hasta: "2026-03-20" }, existentes)).toBe(true);
  });

  it("ignora rechazadas y canceladas", () => {
    expect(rangoSolapaLicenciaActiva({ desde: "2026-04-02", hasta: "2026-04-10" }, existentes)).toBe(false);
  });
});

describe("TK-73 · RN-LIC-03: sin certificado presentado, el tipo que lo exige no se aprueba", () => {
  it("bloquea la aprobación cuando falta la constancia", () => {
    expect(puedeAprobarseLicencia(true, false)).toBe(false);
    expect(puedeAprobarseLicencia(true, true)).toBe(true);
    expect(puedeAprobarseLicencia(false, false)).toBe(true);
  });
});

describe("TK-73 · RN-LIC-05: cancelación propia según estado e inicio", () => {
  it("solicitada siempre; aprobada solo antes del inicio; resueltas nunca", () => {
    expect(puedeCancelarLicenciaPropia("SOLICITADA", "2026-03-01", "2026-03-10")).toBe(true);
    expect(puedeCancelarLicenciaPropia("APROBADA", "2026-03-01", "2026-03-10")).toBe(true);
    expect(puedeCancelarLicenciaPropia("APROBADA", "2026-03-10", "2026-03-10")).toBe(false);
    expect(puedeCancelarLicenciaPropia("RECHAZADA", "2026-03-01", "2026-03-10")).toBe(false);
    expect(puedeCancelarLicenciaPropia("CANCELADA", "2026-03-01", "2026-03-10")).toBe(false);
  });
});
