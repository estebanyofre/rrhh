import { describe, expect, it } from "vitest";
import type { JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import {
  calcularHorasExtraEmpleado,
  conceptosHorasExtraEtapa,
  construirTrabajoEfectivo,
  configuracionHorasExtraParaCalculo,
  type ConfiguracionCategoriaHorasExtra,
} from "./HorasExtraLiquidacion";

const jornada = (fecha: string, tramos: JornadaFecha["tramos"]): JornadaFecha => ({
  fecha,
  fuente: "SEMANAL",
  tramos,
  minutos: tramos.reduce((total, tramo) => total + (tramo.hasta > tramo.desde ? tramo.hasta - tramo.desde : 1440 - tramo.desde), 0),
  minutosAlDiaSiguiente: 0,
});

const recargos = [
  { tipo: "HABIL" as const, milesimas: 50000 },
  { tipo: "SABADO" as const, milesimas: 100000 },
  { tipo: "DOMINGO" as const, milesimas: 100000 },
  { tipo: "FERIADO" as const, milesimas: 100000 },
];

const configMensual: ConfiguracionCategoriaHorasExtra = {
  alcance: "DIARIO",
  umbralMinutos: 480,
  divisorHoras: 200,
  vigenteDesde: "2026-12-01",
};

const jornadaLunes9a18 = [jornada("2026-12-07", [{ desde: 540, hasta: 1080 }])];

describe("TK-67 construir trabajo efectivo de horas extra", () => {
  it("TK-67: la jornada en vacaciones o con falta no es trabajo efectivo; el adicional con tramo sí", () => {
    const trabajo = construirTrabajoEfectivo({
      jornadas: [
        jornada("2026-12-07", [{ desde: 540, hasta: 1020 }]),
        jornada("2026-12-08", [{ desde: 540, hasta: 1020 }]),
        jornada("2026-12-09", [{ desde: 540, hasta: 1020 }]),
      ],
      faltas: [{ fechaDesde: "2026-12-08", fechaHasta: "2026-12-08", descuentaSueldo: false, estadoJustificacion: "JUSTIFICADA" }],
      vacaciones: [{ fechaDesde: "2026-12-09", fechaHasta: "2026-12-09" }],
      adicionales: [
        { fecha: "2026-12-07", minutos: null, tramo: { desde: 1020, hasta: 1080 } },
        { fecha: "2026-12-07", minutos: 30, tramo: null },
      ],
    });
    expect(trabajo.tramos).toEqual([
      { fecha: "2026-12-07", desde: 540, hasta: 1020 },
      { fecha: "2026-12-07", desde: 1020, hasta: 1080 },
    ]);
    expect(trabajo.minutosSinDetalle).toEqual([{ fecha: "2026-12-07", minutos: 30 }]);
  });
});

describe("TK-67 mapeo de la configuración por categoría", () => {
  it("TK-67: mensual deriva el valor hora del básico dividido por el divisor propio", () => {
    expect(configuracionHorasExtraParaCalculo({
      configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: 96000000,
    })).toEqual({
      criterio: "DIARIO",
      umbralMinutos: 480,
      base: { tipo: "MENSUAL_BASICO_DIVISOR", basicoMensualCentavos: 96000000, divisorHorasMensual: 200 },
    });
  });

  it("TK-67: horaria usa el precio por hora y no lleva divisor", () => {
    expect(configuracionHorasExtraParaCalculo({
      configuracion: { ...configMensual, divisorHoras: null },
      modalidadCategoria: "HORARIA",
      precioCentavos: 500000,
    })).toEqual({
      criterio: "DIARIO",
      umbralMinutos: 480,
      base: { tipo: "POR_HORA", importePorHoraCentavos: 500000 },
    });
  });

  it("TK-67: sin precio o sin divisor en mensual no hay configuración calculable", () => {
    expect(configuracionHorasExtraParaCalculo({
      configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: null,
    })).toBeNull();
    expect(configuracionHorasExtraParaCalculo({
      configuracion: { ...configMensual, divisorHoras: null },
      modalidadCategoria: "MENSUAL",
      precioCentavos: 96000000,
    })).toBeNull();
  });
});

describe("TK-67 cálculo de horas extra del empleado", () => {
  const base = {
    tieneHorario: true,
    faltas: [],
    vacaciones: [],
    feriados: [] as string[],
    recargos,
  };

  it("TK-67: mensual paga en bruto el importe extra completo (2 h hábiles al 50 %)", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: 96000000,
      }),
      modalidad: "MENSUAL",
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1080, hasta: 1140 } }],
    });
    expect(calculo.estado).toBe("OK");
    if (calculo.estado !== "OK") return;
    // 10 h efectivas, umbral diario 8 h: 2 h extra. Valor hora 96000000/200 = 480000.
    expect(calculo.resultado.minutosExtra).toBe(120);
    expect(calculo.resultado.importeExtraCentavos).toBe(1440000);
    expect(calculo.importeBrutoCentavos).toBe(1440000);
  });

  it("TK-67: horaria paga en bruto solo el recargo, sin duplicar las horas ya incluidas en la carga", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: { ...configMensual, divisorHoras: null },
        modalidadCategoria: "HORARIA",
        precioCentavos: 500000,
      }),
      modalidad: "HORARIA",
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1080, hasta: 1140 } }],
    });
    expect(calculo.estado).toBe("OK");
    if (calculo.estado !== "OK") return;
    // Importe extra del dominio: 2 h × $5.000 × 1,50 = 1500000. La carga ya paga
    // las 2 h a $5.000, así que al bruto va solo el 50 %: 500000.
    expect(calculo.resultado.importeExtraCentavos).toBe(1500000);
    expect(calculo.importeBrutoCentavos).toBe(500000);
    expect(calculo.detalleBrutoPorRecargo).toEqual([
      { tipo: "HABIL", minutosExtra: 120, horasExtra: 2, milesimas: 50000, importeBrutoCentavos: 500000 },
    ]);
    // El snapshot lleva el valor hora base de la modalidad horaria ($5.000).
    expect(conceptosHorasExtraEtapa(calculo, "2026-12-01")[0]?.nombre)
      .toBe("Recargo por horas extra hábiles (2 h al 50 % · valor hora $ 5.000,00)");
  });

  it("TK-67: una corrección de carga por debajo del trabajo efectivo pide revisar la carga", () => {
    const configuracion = configuracionHorasExtraParaCalculo({
      configuracion: { ...configMensual, divisorHoras: null },
      modalidadCategoria: "HORARIA",
      precioCentavos: 500000,
    });
    // Efectivos: 540 (jornada) + 60 (adicional) = 600 minutos; la carga dice 540.
    const contradictorio = calcularHorasExtraEmpleado({
      ...base, configuracion, modalidad: "HORARIA", cargaConfirmadaMinutos: 540,
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1080, hasta: 1140 } }],
    });
    expect(contradictorio).toEqual({ estado: "SIN_DETALLE", motivo: "CARGA_INSUFICIENTE" });
    const consistente = calcularHorasExtraEmpleado({
      ...base, configuracion, modalidad: "HORARIA", cargaConfirmadaMinutos: 600,
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1080, hasta: 1140 } }],
    });
    expect(consistente.estado).toBe("OK");
  });

  it("TK-67: en mensual la carga no interviene en el recargo (el sueldo va por días)", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: 96000000,
      }),
      modalidad: "MENSUAL",
      cargaConfirmadaMinutos: 0,
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1080, hasta: 1140 } }],
    });
    expect(calculo.estado).toBe("OK");
  });

  it("TK-67: con recargo del 0 % en horaria no entra ningún importe al bruto", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      recargos: [{ tipo: "HABIL", milesimas: 0 }],
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: { ...configMensual, divisorHoras: null },
        modalidadCategoria: "HORARIA",
        precioCentavos: 500000,
      }),
      modalidad: "HORARIA",
      jornadas: jornadaLunes9a18,
      adicionales: [],
    });
    expect(calculo.estado).toBe("OK");
    if (calculo.estado !== "OK") return;
    expect(calculo.importeBrutoCentavos).toBe(0);
    expect(conceptosHorasExtraEtapa(calculo, "2026-12-01")).toEqual([]);
  });

  it("TK-67: el excedente trabajado en un feriado toma el recargo de feriado", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      feriados: ["2026-12-08"],
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: { ...configMensual, divisorHoras: null },
        modalidadCategoria: "HORARIA",
        precioCentavos: 500000,
      }),
      modalidad: "HORARIA",
      jornadas: [jornada("2026-12-08", [{ desde: 540, hasta: 1080 }])],
      adicionales: [],
    });
    expect(calculo.estado).toBe("OK");
    if (calculo.estado !== "OK") return;
    expect(calculo.resultado.detallePorRecargo).toEqual([
      { tipo: "FERIADO", minutosExtra: 60, horasExtra: 1, milesimas: 100000, importeCentavos: 1000000 },
    ]);
    // Horaria: solo el recargo del 100 % de 1 h × 500000 = 500000.
    expect(calculo.importeBrutoCentavos).toBe(500000);
  });

  /** TK-103 · RN-LIQ-54: los tramos confirmados de un día especial no cobran recargo de horas extra. */
  it("TK-103 · RN-LIQ-54: la jornada y los adicionales de una fecha confirmada quedan fuera del trabajo efectivo", () => {
    const trabajo = construirTrabajoEfectivo({
      jornadas: [
        jornada("2026-12-25", [{ desde: 540, hasta: 1020 }]),
        jornada("2026-12-24", [{ desde: 1320, hasta: 240 }]),
        jornada("2026-12-28", [{ desde: 540, hasta: 1020 }]),
      ],
      faltas: [],
      vacaciones: [],
      adicionales: [
        { fecha: "2026-12-25", minutos: null, tramo: { desde: 1020, hasta: 1140 } },
        { fecha: "2026-12-25", minutos: 60, tramo: null },
        { fecha: "2026-12-28", minutos: null, tramo: { desde: 1020, hasta: 1080 } },
      ],
      fechasConfirmadasConTrabajo: ["2026-12-25"],
    });
    // El 24 cruza hacia el feriado confirmado: se trunca a medianoche; el 25
    // confirmado no entra (su pago es el adicional de RN-LIQ-52, no el recargo
    // de horas extra); el 28 sigue computando.
    expect(trabajo.tramos).toEqual([
      { fecha: "2026-12-24", desde: 1320, hasta: 1440 },
      { fecha: "2026-12-28", desde: 540, hasta: 1020 },
      { fecha: "2026-12-28", desde: 1020, hasta: 1080 },
    ]);
    expect(trabajo.minutosSinDetalle).toEqual([]);
  });

  it("TK-103 · RN-LIQ-54: sin fechas confirmadas el trabajo efectivo es el de siempre (TK-67)", () => {
    const trabajo = construirTrabajoEfectivo({
      jornadas: [jornada("2026-12-25", [{ desde: 540, hasta: 1020 }])],
      faltas: [],
      vacaciones: [],
      adicionales: [{ fecha: "2026-12-25", minutos: null, tramo: { desde: 1020, hasta: 1080 } }],
    });
    expect(trabajo.tramos).toEqual([
      { fecha: "2026-12-25", desde: 540, hasta: 1020 },
      { fecha: "2026-12-25", desde: 1020, hasta: 1080 },
    ]);
  });

  it("TK-67: sin configuración por categoría no hay cálculo ni pedido de detalle", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: null,
      modalidad: "MENSUAL",
      jornadas: jornadaLunes9a18,
      adicionales: [],
    });
    expect(calculo).toEqual({ estado: "SIN_CONFIGURACION" });
  });

  it("TK-67: sin horario pide detalle, aunque haya adicionales cargados", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      tieneHorario: false,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: 96000000,
      }),
      modalidad: "MENSUAL",
      jornadas: [],
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 540, hasta: 600 } }],
    });
    expect(calculo).toEqual({ estado: "SIN_DETALLE", motivo: "SIN_HORARIO" });
  });

  it("TK-67: el criterio diario con minutos sin tramo pide el detalle con horario", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: 96000000,
      }),
      modalidad: "MENSUAL",
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: 60, tramo: null }],
    });
    expect(calculo.estado).toBe("SIN_DETALLE");
  });

  it("TK-67: el concepto de etapa para la planilla es fijo en bruto y lleva el importe a pagar", () => {
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: configMensual, modalidadCategoria: "MENSUAL", precioCentavos: 96000000,
      }),
      modalidad: "MENSUAL",
      jornadas: jornadaLunes9a18,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1080, hasta: 1140 } }],
    });
    expect(calculo.estado).toBe("OK");
    if (calculo.estado !== "OK") return;
    const conceptos = conceptosHorasExtraEtapa(calculo, "2026-12-01");
    expect(conceptos).toHaveLength(1);
    expect(conceptos[0]).toMatchObject({
      codigo: "__HORAS_EXTRA_HABIL__",
      tipo: "BONIFICACION",
      etapa: "BRUTO",
      forma: "FIJO",
      montoCentavos: 1440000,
      // El valor hora base ($96.000 ÷ 200 = $4.800) queda en el snapshot.
      nombre: "Horas extra hábiles (2 h al 50 % · valor hora $ 4.800,00)",
    });
  });

  it("TK-67: el desglose por recargo suma exactamente el bruto, una fila por tipo", () => {
    // Sábado 2026-12-12, 10:00 a 15:00 con umbral diario de 120 min: el
    // excedente se reparte hábil (antes de las 13) y sábado (después).
    const calculo = calcularHorasExtraEmpleado({
      ...base,
      configuracion: configuracionHorasExtraParaCalculo({
        configuracion: { alcance: "DIARIO", umbralMinutos: 120, divisorHoras: 200, vigenteDesde: "2026-12-01" },
        modalidadCategoria: "MENSUAL",
        precioCentavos: 96000000,
      }),
      modalidad: "MENSUAL",
      jornadas: [jornada("2026-12-12", [{ desde: 600, hasta: 900 }])],
      adicionales: [],
    });
    expect(calculo.estado).toBe("OK");
    if (calculo.estado !== "OK") return;
    // Valor hora 480000: hábil 1 h × 1,50 = 720000; sábado 2 h × 2,00 = 1920000.
    expect(calculo.importeBrutoCentavos).toBe(2640000);
    const conceptos = conceptosHorasExtraEtapa(calculo, "2026-12-01");
    expect(conceptos.map((concepto) => [concepto.codigo, concepto.montoCentavos, concepto.nombre])).toEqual([
      ["__HORAS_EXTRA_HABIL__", 720000, "Horas extra hábiles (1 h al 50 % · valor hora $ 4.800,00)"],
      ["__HORAS_EXTRA_SABADO__", 1920000, "Horas extra sábado (2 h al 100 % · valor hora $ 4.800,00)"],
    ]);
    expect(conceptos.reduce((total, concepto) => total + concepto.montoCentavos, 0))
      .toBe(calculo.importeBrutoCentavos);
  });
});
