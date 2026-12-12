import { describe, expect, it } from "vitest";
import {
  LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS,
  calcularJornadaNocturna,
  validarConfiguracionJornadaNocturna,
  type ConfiguracionJornadaNocturna,
  type EntradaJornadaNocturna,
} from "./JornadaNocturna";

const entrada = (datos: Partial<EntradaJornadaNocturna> = {}): EntradaJornadaNocturna => ({
  jornadas: [],
  ...datos,
});

const conTramo = (desde: number, hasta: number, fecha = "2026-12-07") => ({
  jornadas: [{ fecha, tramos: [{ desde, hasta }] }],
});

describe("jornada nocturna: clasificación legal 21–06 (TK-68 · RN-LIQ-50)", () => {
  it("TK-68 · RN-LIQ-50: 22:00–04:00 es íntegramente nocturna y no supera el límite de 7 h", () => {
    // 22:00–04:00 cruza la medianoche: 360 minutos, todos en la franja 21–06.
    const resultado = calcularJornadaNocturna(entrada(conTramo(1320, 240)));
    expect(resultado.jornadas).toEqual([
      {
        fecha: "2026-12-07",
        tipo: "INTEGRAMENTE_NOCTURNA",
        minutosTotales: 360,
        minutosNocturnos: 360,
        minutosDiurnos: 0,
        horasNocturnas: 6,
        minutosMixtaEquivalentes: 0,
        limiteIntegraMinutos: LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS,
        limiteIntegraAplica: true,
        minutosSobreLimiteIntegra: 0,
        excedeLimiteIntegra: false,
      },
    ]);
    expect(resultado.cantidadIntegramenteNocturnas).toBe(1);
    expect(resultado.cantidadQueExcedenLimiteIntegra).toBe(0);
  });

  it("TK-68 · RN-LIQ-50: 09:00–17:00 es diurna, sin minutos nocturnos ni equivalencia mixta", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(540, 1020)));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "DIURNA", minutosTotales: 480, minutosNocturnos: 0, minutosDiurnos: 480,
      minutosMixtaEquivalentes: 0, excedeLimiteIntegra: false,
    });
  });

  it("TK-68 · RN-LIQ-50: 14:00–22:00 es mixta y rinde 8 minutos equivalentes por la hora nocturna", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(840, 1320)));
    // Diurnos 14:00–21:00 (420) y nocturnos 21:00–22:00 (60) en la misma jornada.
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "MIXTA", minutosTotales: 480, minutosNocturnos: 60, minutosDiurnos: 420,
      horasNocturnas: 1, minutosMixtaEquivalentes: 8,
    });
    expect(resultado.minutosMixtaEquivalentes).toBe(8);
  });

  it("TK-68 · RN-LIQ-50: la equivalencia mixta es proporcional a los minutos nocturnos", () => {
    // 20:30–21:30: 30 diurnos y 30 nocturnos → 30 × 8 ÷ 60 = 4 minutos equivalentes.
    const resultado = calcularJornadaNocturna(entrada(conTramo(1230, 1290)));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "MIXTA", minutosNocturnos: 30, minutosMixtaEquivalentes: 4,
    });
  });

  it("TK-68 · RN-LIQ-50: la madrugada también parte la jornada en mixta (05:00–13:00)", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(300, 780)));
    // Nocturnos 05:00–06:00 (60); el resto diurno.
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "MIXTA", minutosTotales: 480, minutosNocturnos: 60, minutosDiurnos: 420,
      minutosMixtaEquivalentes: 8,
    });
  });

  it("TK-68 · RN-LIQ-50: dos tramos con pausa (05:00–09:00 y 18:00–22:00) se clasifican como una jornada mixta", () => {
    const resultado = calcularJornadaNocturna(entrada({
      jornadas: [{
        fecha: "2026-12-07",
        tramos: [{ desde: 300, hasta: 540 }, { desde: 1080, hasta: 1320 }],
      }],
    }));
    // La pausa 09:00–18:00 no cuenta: 480 trabajados, 120 nocturnos (05–06 y 21–22).
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "MIXTA", minutosTotales: 480, minutosNocturnos: 120, minutosDiurnos: 360,
      minutosMixtaEquivalentes: 16,
    });
  });

  it("TK-68 · RN-LIQ-50: los bordes 21:00 y 06:00 delimitan la franja sin solapar", () => {
    // Termina justo a las 21:00: sin minutos nocturnos.
    expect(calcularJornadaNocturna(entrada(conTramo(1080, 1260))).jornadas[0]?.minutosNocturnos).toBe(0);
    // Empieza justo a las 06:00: sin minutos nocturnos.
    expect(calcularJornadaNocturna(entrada(conTramo(360, 540))).jornadas[0]?.minutosNocturnos).toBe(0);
    // 20:30–21:30 y 05:30–06:30 aportan 30 minutos nocturnos cada uno.
    expect(calcularJornadaNocturna(entrada(conTramo(1230, 1290))).jornadas[0]?.minutosNocturnos).toBe(30);
    expect(calcularJornadaNocturna(entrada(conTramo(330, 390))).jornadas[0]?.minutosNocturnos).toBe(30);
  });
});

describe("jornada nocturna: límite de la íntegramente nocturna (TK-68 · RN-LIQ-50 · art. 200)", () => {
  it("TK-68 · RN-LIQ-50: exactamente 7 h íntegramente nocturnas no excede el límite", () => {
    // 23:00–06:00 = 420 minutos.
    const resultado = calcularJornadaNocturna(entrada(conTramo(1380, 360)));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 420,
      minutosSobreLimiteIntegra: 0, excedeLimiteIntegra: false,
    });
  });

  it("TK-68 · RN-LIQ-50: 21:00–06:00 (540 minutos) excede el límite de 7 h por 120 minutos", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(1260, 360)));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 540, minutosNocturnos: 540,
      minutosSobreLimiteIntegra: 120, excedeLimiteIntegra: true,
      // La íntegra no genera equivalencia mixta: no se alternan horas diurnas y nocturnas.
      minutosMixtaEquivalentes: 0,
    });
    expect(resultado.cantidadQueExcedenLimiteIntegra).toBe(1);
  });

  it("TK-68 · RN-LIQ-50: con equipos rotativos el límite de 7 h no aplica, pero la clasificación se conserva", () => {
    const resultado = calcularJornadaNocturna(entrada({
      ...conTramo(1260, 360),
      esEquipoRotativo: true,
    }));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 540, minutosNocturnos: 540,
      limiteIntegraAplica: false, minutosSobreLimiteIntegra: 0, excedeLimiteIntegra: false,
    });
    expect(resultado.cantidadQueExcedenLimiteIntegra).toBe(0);
    expect(resultado.esEquipoRotativo).toBe(true);
  });

  it("TK-68 · RN-LIQ-50: con la franja ampliada 20:00–06:00 el tope íntegro sigue siendo el general de 7 h", () => {
    const resultado = calcularJornadaNocturna(entrada({
      ...conTramo(1200, 240), // 20:00–04:00 = 480 minutos, íntegros con la franja ampliada.
      configuracion: { desdeMinutos: 1200, hastaMinutos: 360 },
    }));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", limiteIntegraMinutos: 420,
      minutosSobreLimiteIntegra: 60, excedeLimiteIntegra: true,
    });
  });
});

describe("jornada nocturna: cruce de medianoche y detalle por fecha (TK-68 · RN-LIQ-50)", () => {
  it("TK-68 · RN-LIQ-50: 20:00–02:00 reparte diurnos y nocturnos entre las dos fechas calendario", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(1200, 120)));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "MIXTA", minutosTotales: 360, minutosNocturnos: 300, minutosDiurnos: 60,
    });
    expect(resultado.detallePorFecha).toEqual([
      { fecha: "2026-12-07", minutosTotales: 240, minutosNocturnos: 180, minutosDiurnos: 60 },
      { fecha: "2026-12-08", minutosTotales: 120, minutosNocturnos: 120, minutosDiurnos: 0 },
    ]);
  });

  it("TK-68 · RN-LIQ-50: un turno 22:00–04:00 que entra en la fecha siguiente queda partido a medianoche", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(1320, 240, "2026-12-31")));
    expect(resultado.detallePorFecha).toEqual([
      { fecha: "2026-12-31", minutosTotales: 120, minutosNocturnos: 120, minutosDiurnos: 0 },
      { fecha: "2027-01-01", minutosTotales: 240, minutosNocturnos: 240, minutosDiurnos: 0 },
    ]);
  });

  it("TK-68 · RN-LIQ-50: un tramo hasta la medianoche (21:00–24:00) no crea una fecha siguiente vacía", () => {
    const resultado = calcularJornadaNocturna(entrada(conTramo(1260, 1440)));
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 180, minutosNocturnos: 180,
    });
    expect(resultado.detallePorFecha).toEqual([
      { fecha: "2026-12-07", minutosTotales: 180, minutosNocturnos: 180, minutosDiurnos: 0 },
    ]);
  });

  it("TK-68 · RN-LIQ-50: el detalle por fecha sale ordenado aunque las jornadas vengan desordenadas", () => {
    const resultado = calcularJornadaNocturna(entrada({
      jornadas: [
        { fecha: "2026-12-09", tramos: [{ desde: 540, hasta: 1020 }] },
        { fecha: "2026-12-07", tramos: [{ desde: 1260, hasta: 360 }] },
      ],
    }));
    expect(resultado.jornadas.map((jornada) => jornada.fecha)).toEqual(["2026-12-07", "2026-12-09"]);
    expect(resultado.detallePorFecha.map((detalle) => detalle.fecha)).toEqual([
      "2026-12-07", "2026-12-08", "2026-12-09",
    ]);
  });
});

describe("jornada nocturna: franja por categoría más favorable que la legal (TK-68 · RN-LIQ-50)", () => {
  it("TK-68 · RN-LIQ-50: una franja 20:00–06:00 por convenio clasifica como nocturna la hora 20:00–21:00", () => {
    const resultado = calcularJornadaNocturna(entrada({
      ...conTramo(1140, 1320), // 19:00–22:00.
      configuracion: { desdeMinutos: 1200, hastaMinutos: 360 },
    }));
    // Con la franja legal serían 60 nocturnos; con la del convenio, 120 (20:00–22:00).
    expect(resultado.jornadas[0]).toMatchObject({
      tipo: "MIXTA", minutosTotales: 180, minutosNocturnos: 120, minutosDiurnos: 60,
      minutosMixtaEquivalentes: 16,
    });
    expect(resultado.franja).toEqual({ desdeMinutos: 1200, hastaMinutos: 360 });
  });

  it("TK-68 · RN-LIQ-50: una franja 21:00–07:00 por convenio clasifica como nocturna la hora 06:00–07:00", () => {
    const resultado = calcularJornadaNocturna(entrada({
      ...conTramo(300, 480), // 05:00–08:00.
      configuracion: { desdeMinutos: 1260, hastaMinutos: 420 },
    }));
    expect(resultado.jornadas[0]?.minutosNocturnos).toBe(120);
  });

  it("TK-68 · RN-LIQ-50: sin configuración configurada rige la franja legal 21:00–06:00 y el límite de 420 minutos", () => {
    expect(validarConfiguracionJornadaNocturna({ desdeMinutos: 1260, hastaMinutos: 360 })).toEqual({
      desdeMinutos: 1260, hastaMinutos: 360,
    });
    const resultado = calcularJornadaNocturna(entrada(conTramo(540, 1020)));
    expect(resultado.franja).toEqual({ desdeMinutos: 1260, hastaMinutos: 360 });
    expect(resultado.limiteIntegraMinutos).toBe(420);
  });

  it("TK-68 · RN-LIQ-50: rechaza franjas menos favorables que la legal del art. 200", () => {
    const invalida = { codigo: "LIQ-JORNADA-NOCTURNA-CONFIG-INVALIDA" };
    // Empieza más tarde o termina antes que la franja legal.
    expect(() => validarConfiguracionJornadaNocturna({ desdeMinutos: 1320, hastaMinutos: 360 }))
      .toThrow(expect.objectContaining(invalida));
    expect(() => validarConfiguracionJornadaNocturna({ desdeMinutos: 1260, hastaMinutos: 300 }))
      .toThrow(expect.objectContaining(invalida));
  });

  it("TK-68 · RN-LIQ-50: rechaza minutos de franja fuera de rango o vacíos", () => {
    const invalida = { codigo: "LIQ-JORNADA-NOCTURNA-CONFIG-INVALIDA" };
    expect(() => validarConfiguracionJornadaNocturna({ desdeMinutos: 1440, hastaMinutos: 360 }))
      .toThrow(expect.objectContaining(invalida));
    expect(() => validarConfiguracionJornadaNocturna({ desdeMinutos: 1260, hastaMinutos: 0 }))
      .toThrow(expect.objectContaining(invalida));
    expect(() => validarConfiguracionJornadaNocturna({ desdeMinutos: 1260, hastaMinutos: 1260 }))
      .toThrow(expect.objectContaining(invalida));
    expect(() => validarConfiguracionJornadaNocturna({ desdeMinutos: 1260.5, hastaMinutos: 360 }))
      .toThrow(expect.objectContaining(invalida));
  });
});

describe("jornada nocturna: agregados y entradas inválidas (TK-68 · RN-LIQ-50)", () => {
  it("TK-68 · RN-LIQ-50: los totales suman minutos y conteos por tipo, sin mezclar la equivalencia de la íntegra", () => {
    const resultado = calcularJornadaNocturna(entrada({
      jornadas: [
        { fecha: "2026-12-07", tramos: [{ desde: 540, hasta: 1020 }] }, // diurna 480.
        { fecha: "2026-12-08", tramos: [{ desde: 840, hasta: 1320 }] }, // mixta: 420 + 60.
        { fecha: "2026-12-09", tramos: [{ desde: 1320, hasta: 240 }] }, // íntegra 360.
      ],
    }));
    expect(resultado).toMatchObject({
      minutosTotales: 1320, minutosNocturnos: 420, minutosDiurnos: 900,
      horasNocturnas: 7, minutosMixtaEquivalentes: 8,
      cantidadJornadas: 3, cantidadDiurnas: 1, cantidadMixtas: 1, cantidadIntegramenteNocturnas: 1,
    });
  });

  it("TK-68 · RN-LIQ-50: sin jornadas el resultado es cero en todos los agregados", () => {
    const resultado = calcularJornadaNocturna(entrada());
    expect(resultado).toMatchObject({
      minutosTotales: 0, minutosNocturnos: 0, minutosDiurnos: 0, horasNocturnas: 0,
      minutosMixtaEquivalentes: 0, cantidadJornadas: 0, cantidadQueExcedenLimiteIntegra: 0,
    });
    expect(resultado.jornadas).toEqual([]);
    expect(resultado.detallePorFecha).toEqual([]);
  });

  it("TK-68 · RN-LIQ-50: rechaza fechas y tramos inválidos, y jornadas sin tramos", () => {
    const invalido = { codigo: "LIQ-JORNADA-NOCTURNA-TRAMO-INVALIDO" };
    expect(() => calcularJornadaNocturna(entrada(conTramo(540, 720, "2026-02-30"))))
      .toThrow(expect.objectContaining(invalido));
    expect(() => calcularJornadaNocturna(entrada(conTramo(600, 600))))
      .toThrow(expect.objectContaining(invalido));
    expect(() => calcularJornadaNocturna(entrada(conTramo(1440, 720))))
      .toThrow(expect.objectContaining(invalido));
    expect(() => calcularJornadaNocturna(entrada(conTramo(540, 0))))
      .toThrow(expect.objectContaining(invalido));
    expect(() => calcularJornadaNocturna(entrada({
      jornadas: [{ fecha: "2026-12-07", tramos: [] }],
    }))).toThrow(expect.objectContaining(invalido));
  });

  it("TK-68 · RN-LIQ-50: rechaza tramos solapados dentro de una jornada y entre jornadas que cruzan la medianoche", () => {
    const solapada = { codigo: "LIQ-JORNADA-NOCTURNA-SOLAPADA" };
    expect(() => calcularJornadaNocturna(entrada({
      jornadas: [{
        fecha: "2026-12-07",
        tramos: [{ desde: 540, hasta: 720 }, { desde: 700, hasta: 800 }],
      }],
    }))).toThrow(expect.objectContaining(solapada));
    // La primera jornada ocupa 01:00–02:00 del 08/12 y la segunda también empieza ahí.
    expect(() => calcularJornadaNocturna(entrada({
      jornadas: [
        { fecha: "2026-12-07", tramos: [{ desde: 1320, hasta: 120 }] },
        { fecha: "2026-12-08", tramos: [{ desde: 60, hasta: 180 }] },
      ],
    }))).toThrow(expect.objectContaining(solapada));
  });

  it("TK-68 · RN-LIQ-50: la configuración inválida también se rechaza al calcular", () => {
    expect(() => calcularJornadaNocturna(entrada({
      ...conTramo(540, 1020),
      configuracion: { desdeMinutos: 1320, hastaMinutos: 360 } satisfies ConfiguracionJornadaNocturna,
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-JORNADA-NOCTURNA-CONFIG-INVALIDA" }));
  });
});
