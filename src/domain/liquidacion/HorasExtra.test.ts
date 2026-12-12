import { describe, expect, it } from "vitest";
import {
  calcularHorasExtra,
  validarConfiguracionHorasExtra,
  type ConfiguracionHorasExtra,
  type EntradaHorasExtra,
} from "./HorasExtra";
import type { RecargoVigente } from "./PropuestaHoras";

const recargos: readonly RecargoVigente[] = [
  { tipo: "HABIL", milesimas: 50000 },
  { tipo: "SABADO", milesimas: 100000 },
  { tipo: "DOMINGO", milesimas: 100000 },
  { tipo: "FERIADO", milesimas: 100000 },
];

const porHora = (importePorHoraCentavos = 100000) => ({
  tipo: "POR_HORA" as const,
  importePorHoraCentavos,
});

const configDiaria = (datos: Partial<ConfiguracionHorasExtra> = {}): ConfiguracionHorasExtra => ({
  criterio: "DIARIO",
  umbralMinutos: 480,
  base: porHora(),
  ...datos,
});

const entrada = (datos: Partial<EntradaHorasExtra>): EntradaHorasExtra => ({
  configuracion: configDiaria(),
  tramos: [],
  minutosSinDetalle: [],
  feriados: [],
  recargos,
  ...datos,
});

describe("horas extra: criterio diario (TK-67)", () => {
  it("TK-67: 9 h 30 min con límite diario de 8 h deja 1 h 30 min extra hábil", () => {
    const resultado = calcularHorasExtra(entrada({
      // Lunes 2026-12-07, 09:00 a 18:30 = 570 minutos efectivos.
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 1110 }],
    }));
    expect(resultado.minutosEfectivos).toBe(570);
    expect(resultado.minutosNormales).toBe(480);
    expect(resultado.minutosExtra).toBe(90);
    expect(resultado.horasExtra).toBe(1.5);
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "HABIL", minutosExtra: 90, horasExtra: 1.5, milesimas: 50000, importeCentavos: 225000 },
    ]);
    // 100000 centavos/h × 1,5 h × 1,50 (recargo 50 %) = 225000, half-up por rubro.
    expect(resultado.importeExtraCentavos).toBe(225000);
    expect(resultado.valorHoraBaseCentavos).toBe(100000);
    expect(resultado.detallePorFecha).toEqual([
      { fecha: "2026-12-07", minutosEfectivos: 570, minutosExtra: 90 },
    ]);
  });

  it("TK-67: exactamente en el límite diario no hay excedente", () => {
    const resultado = calcularHorasExtra(entrada({
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 1020 }],
    }));
    expect(resultado.minutosExtra).toBe(0);
    expect(resultado.importeExtraCentavos).toBe(0);
    expect(resultado.detallePorRecargo).toEqual([]);
  });
});

describe("horas extra: criterio mensual (TK-67)", () => {
  it("TK-67: el excedente mensual se atribuye cronológicamente desde que se cruza el umbral", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ criterio: "MENSUAL", umbralMinutos: 900 }),
      tramos: [
        { fecha: "2026-12-07", desde: 540, hasta: 1020 },
        { fecha: "2026-12-08", desde: 540, hasta: 1020 },
      ],
    }));
    // 480 + 480 efectivos; el umbral se cruza el martes a las 16:00: quedan 60 extra.
    expect(resultado.minutosEfectivos).toBe(960);
    expect(resultado.minutosExtra).toBe(60);
    expect(resultado.detallePorFecha).toEqual([
      { fecha: "2026-12-07", minutosEfectivos: 480, minutosExtra: 0 },
      { fecha: "2026-12-08", minutosEfectivos: 480, minutosExtra: 60 },
    ]);
    expect(resultado.importeExtraCentavos).toBe(150000);
  });

  it("TK-67: 200 h con límite mensual de 192 h deja 8 h extra", () => {
    const dias = Array.from({ length: 25 }, (_, i) => ({
      fecha: `2026-12-${String(i + 1).padStart(2, "0")}`,
      minutos: 480,
    }));
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ criterio: "MENSUAL", umbralMinutos: 11520 }),
      minutosSinDetalle: dias,
    }));
    expect(resultado.minutosEfectivos).toBe(12000);
    expect(resultado.minutosExtra).toBe(480);
    expect(resultado.horasExtra).toBe(8);
  });
});

describe("horas extra: franja, medianoche y orden (TK-67 · RN-LIQ-26)", () => {
  it("TK-67 · RN-LIQ-26: el excedente del sábado se reparte hábil antes de las 13 y sábado después", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ umbralMinutos: 120 }),
      // Sábado 2026-12-12, 10:00 a 15:00 = 300 minutos; extra desde las 12:00.
      tramos: [{ fecha: "2026-12-12", desde: 600, hasta: 900 }],
    }));
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "HABIL", minutosExtra: 60, horasExtra: 1, milesimas: 50000, importeCentavos: 150000 },
      { tipo: "SABADO", minutosExtra: 120, horasExtra: 2, milesimas: 100000, importeCentavos: 400000 },
    ]);
    expect(resultado.importeExtraCentavos).toBe(550000);
  });

  it("TK-67 · RN-LIQ-26: un tramo que cruza la medianoche reparte el excedente entre las dos fechas", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ umbralMinutos: 200 }),
      // Viernes 21:00 a sábado 05:00 (RN-HOR-03): 180 el viernes y 300 el sábado.
      tramos: [{ fecha: "2026-12-11", desde: 1260, hasta: 300 }],
    }));
    expect(resultado.detallePorFecha).toEqual([
      { fecha: "2026-12-11", minutosEfectivos: 180, minutosExtra: 0 },
      { fecha: "2026-12-12", minutosEfectivos: 300, minutosExtra: 100 },
    ]);
    // Madrugada del sábado, antes de las 13: recargo hábil.
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "HABIL", minutosExtra: 100, horasExtra: 100 / 60, milesimas: 50000, importeCentavos: 250000 },
    ]);
  });

  it("TK-67: los tramos desordenados se clasifican por reloj, no por orden de carga", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ umbralMinutos: 100 }),
      tramos: [
        { fecha: "2026-12-12", desde: 780, hasta: 900 },
        { fecha: "2026-12-12", desde: 600, hasta: 780 },
      ],
    }));
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "HABIL", minutosExtra: 80, horasExtra: 80 / 60, milesimas: 50000, importeCentavos: 200000 },
      { tipo: "SABADO", minutosExtra: 120, horasExtra: 2, milesimas: 100000, importeCentavos: 400000 },
    ]);
  });

  it("TK-67 · RN-LIQ-26: el excedente en un feriado toma el recargo feriado", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ umbralMinutos: 60 }),
      feriados: ["2026-12-08"],
      tramos: [{ fecha: "2026-12-08", desde: 540, hasta: 660 }],
    }));
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "FERIADO", minutosExtra: 60, horasExtra: 1, milesimas: 100000, importeCentavos: 200000 },
    ]);
  });

  it("TK-67: sin trabajo efectivo no hay extra ni importe", () => {
    const resultado = calcularHorasExtra(entrada({}));
    expect(resultado).toMatchObject({
      minutosEfectivos: 0, minutosExtra: 0, horasExtra: 0, importeExtraCentavos: 0,
    });
    expect(resultado.detallePorRecargo).toEqual([]);
    expect(resultado.detallePorFecha).toEqual([]);
  });
});

describe("horas extra: detalle exigido y entradas inválidas (TK-67)", () => {
  it("TK-67: el criterio diario exige detalle por día y rechaza minutos sin horario", () => {
    expect(() => calcularHorasExtra(entrada({
      minutosSinDetalle: [{ fecha: "2026-12-07", minutos: 60 }],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-SIN-DETALLE" }));
  });

  it("TK-67: el criterio mensual admite minutos sin detalle, con la clase de la fecha", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ criterio: "MENSUAL", umbralMinutos: 60 }),
      // Sábado: sin reloj, la clase completa de la fecha es sábado.
      minutosSinDetalle: [{ fecha: "2026-12-12", minutos: 120 }],
    }));
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "SABADO", minutosExtra: 60, horasExtra: 1, milesimas: 100000, importeCentavos: 200000 },
    ]);
  });

  it("TK-67: rechaza tramos solapados de la misma fecha", () => {
    expect(() => calcularHorasExtra(entrada({
      tramos: [
        { fecha: "2026-12-07", desde: 540, hasta: 720 },
        { fecha: "2026-12-07", desde: 700, hasta: 800 },
      ],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-SOLAPADA" }));
  });

  it("TK-67: rechaza tramos y minutos inválidos", () => {
    expect(() => calcularHorasExtra(entrada({
      tramos: [{ fecha: "2026-02-30", desde: 540, hasta: 720 }],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-TRAMO-INVALIDO" }));
    expect(() => calcularHorasExtra(entrada({
      tramos: [{ fecha: "2026-12-07", desde: 600, hasta: 600 }],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-TRAMO-INVALIDO" }));
    expect(() => calcularHorasExtra(entrada({
      configuracion: configDiaria({ criterio: "MENSUAL" }),
      minutosSinDetalle: [{ fecha: "2026-12-07", minutos: 0 }],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-MINUTOS-INVALIDOS" }));
    expect(() => calcularHorasExtra(entrada({
      configuracion: configDiaria({ criterio: "MENSUAL" }),
      minutosSinDetalle: [
        { fecha: "2026-12-07", minutos: 1000 },
        { fecha: "2026-12-07", minutos: 1000 },
      ],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-MINUTOS-INVALIDOS" }));
  });

  it("TK-67: rechaza recargo faltante o duplicado para el excedente", () => {
    // 540 minutos efectivos con umbral diario de 480: 60 extra hábiles.
    expect(() => calcularHorasExtra(entrada({
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 1080 }],
      recargos: [{ tipo: "SABADO", milesimas: 100000 }],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-RECARGO-FALTANTE" }));
    expect(() => calcularHorasExtra(entrada({
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 1080 }],
      recargos: [...recargos, { tipo: "HABIL", milesimas: 50000 }],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-RECARGO-INVALIDO" }));
  });
});

describe("horas extra: valoración (TK-67 · RN-LIQ-18)", () => {
  it("TK-67: en sueldo mensual el valor hora es básico/divisor configurable, independiente del umbral", () => {
    const datos = entrada({
      configuracion: configDiaria({
        criterio: "MENSUAL",
        umbralMinutos: 60,
        base: { tipo: "MENSUAL_BASICO_DIVISOR", basicoMensualCentavos: 96000000, divisorHorasMensual: 192 },
      }),
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 720 }],
    });
    const resultado = calcularHorasExtra(datos);
    // Valor hora: 96000000 ÷ 192 = 500000. Extra: 2 h hábiles × 1,50 = 1500000.
    expect(resultado.valorHoraBaseCentavos).toBe(500000);
    expect(resultado.minutosExtra).toBe(120);
    expect(resultado.importeExtraCentavos).toBe(1500000);

    // Otro divisor cambia el valor hora pero no la clasificación.
    const conOtroDivisor = calcularHorasExtra(entrada({
      ...datos,
      configuracion: configDiaria({
        criterio: "MENSUAL",
        umbralMinutos: 60,
        base: { tipo: "MENSUAL_BASICO_DIVISOR", basicoMensualCentavos: 96000000, divisorHorasMensual: 240 },
      }),
    }));
    expect(conOtroDivisor.valorHoraBaseCentavos).toBe(400000);
    expect(conOtroDivisor.minutosExtra).toBe(120);
    expect(conOtroDivisor.importeExtraCentavos).toBe(1200000);
  });

  it("TK-67 · RN-LIQ-18: el importe se redondea half-up una sola vez por tipo de recargo", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ umbralMinutos: 59, base: porHora(10020) }),
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 600 }],
    }));
    // 1 minuto extra: 10020 × (1/60) × 1,50 = 250,5 centavos → 251.
    expect(resultado.detallePorRecargo).toEqual([
      { tipo: "HABIL", minutosExtra: 1, horasExtra: 1 / 60, milesimas: 50000, importeCentavos: 251 },
    ]);
  });

  it("TK-67: rechaza divisor no positivo e importe por hora negativo", () => {
    expect(() => validarConfiguracionHorasExtra(configDiaria({
      base: { tipo: "MENSUAL_BASICO_DIVISOR", basicoMensualCentavos: 1000, divisorHorasMensual: 0 },
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-CONFIG-INVALIDA" }));
    expect(() => validarConfiguracionHorasExtra(configDiaria({ base: porHora(-1) })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-CONFIG-INVALIDA" }));
  });
});

describe("configuración de horas extra (TK-67)", () => {
  it("TK-67: umbral cero deja todo el trabajo efectivo como extra", () => {
    const resultado = calcularHorasExtra(entrada({
      configuracion: configDiaria({ umbralMinutos: 0 }),
      tramos: [{ fecha: "2026-12-07", desde: 540, hasta: 600 }],
    }));
    expect(resultado.minutosExtra).toBe(60);
    expect(resultado.minutosNormales).toBe(0);
  });

  it("TK-67: rechaza umbrales fuera del rango de su alcance y criterio desconocido", () => {
    expect(() => validarConfiguracionHorasExtra(configDiaria({ umbralMinutos: 1441 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-CONFIG-INVALIDA" }));
    expect(() => validarConfiguracionHorasExtra(configDiaria({ criterio: "MENSUAL", umbralMinutos: 44641 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-CONFIG-INVALIDA" }));
    expect(() => validarConfiguracionHorasExtra(configDiaria({ umbralMinutos: -1 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-CONFIG-INVALIDA" }));
    expect(() => validarConfiguracionHorasExtra(
      configDiaria({ criterio: "SEMANAL" as ConfiguracionHorasExtra["criterio"] }),
    )).toThrow(expect.objectContaining({ codigo: "LIQ-HORAS-EXTRA-CONFIG-INVALIDA" }));
  });
});
