import { describe, expect, it } from "vitest";
import type { FormaPagoLinea } from "./FormaPagoLinea";
import {
  esCasoDudosoReparto,
  exigirValidacionServicioIndependiente,
  formaRequiereValidacion,
} from "./RepartoMixto";

const dependiente: FormaPagoLinea = { id: 1, porcentajeRd: 10000, porcentajeMt: 0 };
const mixta: FormaPagoLinea = { id: 2, porcentajeRd: 5000, porcentajeMt: 5000 };
const monotributo: FormaPagoLinea = { id: 3, porcentajeRd: 0, porcentajeMt: 10000 };

describe("TK-75 · RN-MIX-02: solo la parte monotributista exige validación", () => {
  it("la dependencia pura no la exige; la mixta y el monotributo total sí", () => {
    expect(formaRequiereValidacion(dependiente)).toBe(false);
    expect(formaRequiereValidacion(mixta)).toBe(true);
    expect(formaRequiereValidacion(monotributo)).toBe(true);
  });

  it("con validación vigente la línea se puede generar; sin ella no", () => {
    expect(() => exigirValidacionServicioIndependiente(dependiente, false)).not.toThrow();
    expect(() => exigirValidacionServicioIndependiente(mixta, true)).not.toThrow();
    expect(() => exigirValidacionServicioIndependiente(mixta, false))
      .toThrow(expect.objectContaining({ codigo: "MIX-FORMA-SIN-VALIDACION" }));
    expect(() => exigirValidacionServicioIndependiente(monotributo, false))
      .toThrow(expect.objectContaining({ codigo: "MIX-FORMA-SIN-VALIDACION" }));
  });
});

describe("TK-75 · RN-MIX-04: el caso dudoso es la forma con parte monotributista sin validación", () => {
  it("marca la mixta sin validar y no marca la dependiente ni la validada", () => {
    expect(esCasoDudosoReparto(mixta, false)).toBe(true);
    expect(esCasoDudosoReparto(monotributo, false)).toBe(true);
    expect(esCasoDudosoReparto(mixta, true)).toBe(false);
    expect(esCasoDudosoReparto(dependiente, false)).toBe(false);
  });
});
