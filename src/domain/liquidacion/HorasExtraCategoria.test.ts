import { describe, expect, it } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import {
  configuracionHorasExtraVigenteEn,
  validarConfiguracionHorasExtraCategoria,
  type ConfiguracionHorasExtraCategoria,
} from "./HorasExtraCategoria";

const datos = (cambios: Partial<ConfiguracionHorasExtraCategoria> = {}): ConfiguracionHorasExtraCategoria => ({
  categoriaId: idDe<"Categoria">(3),
  modalidadCategoria: "MENSUAL",
  alcance: "DIARIO",
  umbralMinutos: 480,
  divisorHoras: 240,
  vigenteDesde: "2027-01-01",
  motivo: "  Criterio inicial  ",
  ...cambios,
});

/** TK-67: un criterio por categoría (diario o mensual, excluyentes) con umbral en minutos. */
describe("TK-67 · configuración de horas extra por categoría", () => {
  it("acepta el criterio diario con umbral de 8 h y divisor propio de la categoría mensual", () => {
    expect(validarConfiguracionHorasExtraCategoria(datos())).toMatchObject({
      alcance: "DIARIO",
      umbralMinutos: 480,
      divisorHoras: 240,
      motivo: "Criterio inicial",
    });
  });

  it("acepta el criterio mensual con umbral de 192 h, independiente del divisor", () => {
    expect(validarConfiguracionHorasExtraCategoria(datos({
      alcance: "MENSUAL",
      umbralMinutos: 11520,
      divisorHoras: 200,
    }))).toMatchObject({ alcance: "MENSUAL", umbralMinutos: 11520, divisorHoras: 200 });
  });

  it("una categoría horaria no lleva divisor: vale el precio por hora", () => {
    expect(validarConfiguracionHorasExtraCategoria(datos({
      modalidadCategoria: "HORARIA",
      divisorHoras: null,
    }))).toMatchObject({ modalidadCategoria: "HORARIA", divisorHoras: null });
    expect(() => validarConfiguracionHorasExtraCategoria(datos({
      modalidadCategoria: "HORARIA",
      divisorHoras: 240,
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
  });

  it("una categoría mensual exige divisor mayor que cero para derivar el valor hora", () => {
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ divisorHoras: null })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ divisorHoras: 0 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ divisorHoras: 200.5 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
  });

  it("el umbral es un entero en minutos dentro del día o del mes según el criterio", () => {
    expect(validarConfiguracionHorasExtraCategoria(datos({ umbralMinutos: 0 })).umbralMinutos).toBe(0);
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ umbralMinutos: 1441 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ alcance: "MENSUAL", umbralMinutos: 44641 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ umbralMinutos: -1 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ umbralMinutos: 480.5 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" }));
  });

  it("rechaza un alcance distinto de diario o mensual y una vigencia inválida", () => {
    expect(() => validarConfiguracionHorasExtraCategoria(datos({
      alcance: "SEMANAL" as ConfiguracionHorasExtraCategoria["alcance"],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-ALCANCE-INVALIDO" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ vigenteDesde: "2027-02-30" })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VIGENCIA-INVALIDA" }));
    expect(() => validarConfiguracionHorasExtraCategoria(datos({ vigenteDesde: "01/01/2027" })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-VIGENCIA-INVALIDA" }));
  });
});

/**
 * Contrato de consumo (TK-67): quien calcula pide la configuración vigente
 * en una fecha sobre el historial; sin vigencia en esa fecha no hay criterio.
 */
describe("TK-67 · consumo de la configuración vigente", () => {
  const historial = [
    { id: 2, alcance: "MENSUAL" as const, vigenteDesde: "2027-03-01", vigenteHasta: null },
    { id: 1, alcance: "DIARIO" as const, vigenteDesde: "2027-01-01", vigenteHasta: "2027-02-28" },
  ];

  it("devuelve la configuración cuya vigencia contiene la fecha", () => {
    expect(configuracionHorasExtraVigenteEn(historial, "2027-02-15")).toMatchObject({ id: 1, alcance: "DIARIO" });
    expect(configuracionHorasExtraVigenteEn(historial, "2027-03-01")).toMatchObject({ id: 2, alcance: "MENSUAL" });
  });

  it("sin vigencia en la fecha devuelve undefined", () => {
    expect(configuracionHorasExtraVigenteEn(historial, "2026-12-31")).toBeUndefined();
  });
});
