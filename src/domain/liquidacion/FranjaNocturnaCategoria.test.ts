import { describe, expect, it } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import {
  FRANJA_NOCTURNA_LEGAL,
  configuracionFranjaNocturnaVigenteEn,
  cubrirFranjaLegalNocturna,
  validarConfiguracionFranjaNocturnaCategoria,
  type ConfiguracionFranjaNocturnaCategoria,
} from "./FranjaNocturnaCategoria";

const datos = (cambios: Partial<ConfiguracionFranjaNocturnaCategoria> = {}): ConfiguracionFranjaNocturnaCategoria => ({
  categoriaId: idDe<"Categoria">(3),
  // 21:00 a 06:00: la franja legal por defecto, sin CCT inventado.
  desdeMinutos: 1260,
  hastaMinutos: 360,
  vigenteDesde: "2027-01-01",
  motivo: "  Franja inicial  ",
  ...cambios,
});

/** TK-68 · UC-77 · RN-LIQ-49: franja nocturna por categoría con vigencia; por defecto 21–06. */
describe("TK-68 · configuración de franja nocturna por categoría", () => {
  it("la franja legal por defecto es 21:00–06:00 (1260 a 360 minutos)", () => {
    expect(FRANJA_NOCTURNA_LEGAL).toEqual({ desdeMinutos: 1260, hastaMinutos: 360 });
    expect(validarConfiguracionFranjaNocturnaCategoria(datos())).toMatchObject({
      desdeMinutos: 1260,
      hastaMinutos: 360,
      motivo: "Franja inicial",
    });
  });

  it("acepta una extensión más favorable que contiene la franja legal", () => {
    // 20:00–07:00 extiende ambos extremos sin reducir la franja legal.
    expect(validarConfiguracionFranjaNocturnaCategoria(datos({
      desdeMinutos: 1200,
      hastaMinutos: 420,
    }))).toMatchObject({ desdeMinutos: 1200, hastaMinutos: 420 });
    // Solo extender el final (21:00–07:00) o solo el inicio (20:00–06:00) también vale.
    expect(cubrirFranjaLegalNocturna(1260, 420)).toBe(true);
    expect(cubrirFranjaLegalNocturna(1200, 360)).toBe(true);
    expect(cubrirFranjaLegalNocturna(1260, 360)).toBe(true);
  });

  it("rechaza una franja que reduce la legal por cualquiera de los dos extremos", () => {
    // Empieza después de las 21:00: pierde el tramo 21:00–22:00.
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ desdeMinutos: 1320 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-REDUCIDA" }));
    // Termina antes de las 06:00: pierde el tramo 05:00–06:00.
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ hastaMinutos: 300 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-REDUCIDA" }));
    expect(cubrirFranjaLegalNocturna(1320, 420)).toBe(false);
    expect(cubrirFranjaLegalNocturna(1200, 300)).toBe(false);
    // 00:00–06:00 cubre la madrugada pero pierde la noche anterior.
    expect(cubrirFranjaLegalNocturna(0, 360)).toBe(false);
    // 20:00–00:00 cubre el inicio de la noche pero pierde la madrugada.
    expect(cubrirFranjaLegalNocturna(1200, 1440)).toBe(false);
  });

  it("los minutos siguen la convención de tramos: enteros, desde 0–1439, hasta 1–1440 y distintos", () => {
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ desdeMinutos: 1260.5 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ desdeMinutos: -1 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ desdeMinutos: 1440 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ hastaMinutos: 0 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ hastaMinutos: 1441 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ desdeMinutos: 360, hastaMinutos: 360 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO" }));
  });

  it("rechaza una vigencia inválida", () => {
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ vigenteDesde: "2027-02-30" })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VIGENCIA-INVALIDA" }));
    expect(() => validarConfiguracionFranjaNocturnaCategoria(datos({ vigenteDesde: "01/01/2027" })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-FRANJA-NOCTURNA-VIGENCIA-INVALIDA" }));
  });
});

/**
 * Contrato de consumo (TK-68 · UC-77 · RN-LIQ-49): quien calcula pide la
 * configuración vigente en una fecha sobre el historial; sin vigencia en
 * esa fecha rige la franja legal por defecto (FRANJA_NOCTURNA_LEGAL).
 */
describe("TK-68 · consumo de la franja nocturna vigente", () => {
  const historial = [
    { id: 2, desdeMinutos: 1200, hastaMinutos: 420, vigenteDesde: "2027-03-01", vigenteHasta: null },
    { id: 1, desdeMinutos: 1260, hastaMinutos: 360, vigenteDesde: "2027-01-01", vigenteHasta: "2027-02-28" },
  ];

  it("devuelve la configuración cuya vigencia contiene la fecha", () => {
    expect(configuracionFranjaNocturnaVigenteEn(historial, "2027-02-15")).toMatchObject({ id: 1, desdeMinutos: 1260 });
    expect(configuracionFranjaNocturnaVigenteEn(historial, "2027-03-01")).toMatchObject({ id: 2, desdeMinutos: 1200 });
  });

  it("sin vigencia en la fecha devuelve undefined: rige la franja legal por defecto", () => {
    expect(configuracionFranjaNocturnaVigenteEn(historial, "2026-12-31")).toBeUndefined();
    expect(FRANJA_NOCTURNA_LEGAL.hastaMinutos).toBe(360);
  });
});
