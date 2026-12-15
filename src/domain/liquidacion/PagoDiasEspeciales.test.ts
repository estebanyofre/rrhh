import { describe, expect, it } from "vitest";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import {
  calcularPagoDiasEspeciales,
  porcentajeDiaEspecialVigenteEn,
  validarPorcentajeDiaEspecial,
  type EntradaPagoDiasEspeciales,
  type PorcentajeDiaEspecialVigente,
} from "./PagoDiasEspeciales";

/** Horario lun a vie 09:00–17:00 (480 min), con excepción sin jornada el 2026-12-25. */
const horario: VigenciaHorario = {
  vigenteDesde: "2026-01-01",
  vigenteHasta: null,
  semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana,
    semanaCiclo: 1,
    tramos: [{ desde: 540, hasta: 1020 }],
  })),
  reglasMensuales: [],
  excepciones: [{ fecha: "2026-12-25", sinJornada: true, tramos: [] }],
};

const porcentajes: readonly PorcentajeDiaEspecialVigente[] = [
  { caso: "FERIADO_TRABAJADO", milesimas: 100000, vigenteDesde: "2020-01-01", vigenteHasta: null },
  { caso: "FERIADO_NO_TRABAJADO", milesimas: 100000, vigenteDesde: "2020-01-01", vigenteHasta: null },
  { caso: "NO_LABORABLE_TRABAJADO", milesimas: 0, vigenteDesde: "2020-01-01", vigenteHasta: null },
  { caso: "NO_LABORABLE_NO_TRABAJADO", milesimas: 100000, vigenteDesde: "2020-01-01", vigenteHasta: null },
];

const entrada = (cambios: Partial<EntradaPagoDiasEspeciales> = {}): EntradaPagoDiasEspeciales => ({
  modalidad: "HORARIA",
  precioCentavos: 500000,
  divisorHoras: null,
  fechaIngreso: "2026-01-01",
  fechaEgreso: null,
  desde: "2026-12-01",
  hasta: "2026-12-31",
  horarios: [horario],
  dias: [],
  porcentajes,
  ...cambios,
});

/** TK-103 · RN-LIQ-51 (UC-101): porcentajes por empresa, caso y vigencia en milésimas. */
describe("TK-103 · RN-LIQ-51: validación del porcentaje de día especial", () => {
  it("acepta 100 % en milésimas, recorta el motivo y conserva la vigencia", () => {
    expect(validarPorcentajeDiaEspecial({
      empresaId: 1, caso: "FERIADO_TRABAJADO", milesimas: 100000,
      vigenteDesde: "2026-12-01", motivo: "  Validado por el contador  ",
    })).toEqual({
      empresaId: 1, caso: "FERIADO_TRABAJADO", milesimas: 100000,
      vigenteDesde: "2026-12-01", motivo: "Validado por el contador",
    });
  });

  it.each([0, 200000])("acepta los extremos del rango 0..200000 (%s)", (milesimas) => {
    expect(validarPorcentajeDiaEspecial({
      empresaId: 1, caso: "NO_LABORABLE_TRABAJADO", milesimas, vigenteDesde: "2026-12-01",
    }).milesimas).toBe(milesimas);
  });

  it.each([-1, 200001, 0.5, Number.NaN])("rechaza el porcentaje inválido %s", (milesimas) => {
    expect(() => validarPorcentajeDiaEspecial({
      empresaId: 1, caso: "FERIADO_TRABAJADO", milesimas, vigenteDesde: "2026-12-01",
    })).toThrow(expect.objectContaining({ codigo: "FER-PAGO-PORCENTAJE-INVALIDO" }));
  });

  it("rechaza un caso desconocido y una vigencia que no es fecha calendario", () => {
    expect(() => validarPorcentajeDiaEspecial({
      empresaId: 1, caso: "OTRO" as never, milesimas: 100000, vigenteDesde: "2026-12-01",
    })).toThrow(expect.objectContaining({ codigo: "FER-PAGO-CASO-INVALIDO" }));
    expect(() => validarPorcentajeDiaEspecial({
      empresaId: 1, caso: "FERIADO_TRABAJADO", milesimas: 100000, vigenteDesde: "01/12/2026",
    })).toThrow(expect.objectContaining({ codigo: "FER-PAGO-VIGENCIA-INVALIDA" }));
    expect(() => validarPorcentajeDiaEspecial({
      empresaId: 1, caso: "FERIADO_TRABAJADO", milesimas: 100000, vigenteDesde: "2026-02-30",
    })).toThrow(expect.objectContaining({ codigo: "FER-PAGO-VIGENCIA-INVALIDA" }));
  });

  it("resuelve el porcentaje vigente en la fecha del día especial", () => {
    const historial: readonly PorcentajeDiaEspecialVigente[] = [
      { caso: "FERIADO_TRABAJADO", milesimas: 100000, vigenteDesde: "2020-01-01", vigenteHasta: "2026-12-24" },
      { caso: "FERIADO_TRABAJADO", milesimas: 150000, vigenteDesde: "2026-12-25", vigenteHasta: null },
    ];
    expect(porcentajeDiaEspecialVigenteEn(historial, "FERIADO_TRABAJADO", "2026-12-24")).toBe(100000);
    expect(porcentajeDiaEspecialVigenteEn(historial, "FERIADO_TRABAJADO", "2026-12-25")).toBe(150000);
    expect(porcentajeDiaEspecialVigenteEn(historial, "FERIADO_NO_TRABAJADO", "2026-12-25")).toBeNull();
  });
});

/** TK-103 · RN-LIQ-52: feriado nacional trabajado paga solo el adicional, sin duplicar la base. */
describe("TK-103 · RN-LIQ-52: feriado nacional trabajado", () => {
  const feriadoTrabajado = {
    fecha: "2026-12-25", tipo: "FERIADO_NACIONAL" as const,
    confirmacion: [{ desde: 540, hasta: 1020 }],
  };

  it("horaria: 8 h confirmadas al 100 % pagan solo el adicional (8 × $5.000)", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({ dias: [feriadoTrabajado] }));
    expect(resultado.detallePorCaso).toEqual([{
      caso: "FERIADO_TRABAJADO", minutos: 480, horas: 8,
      valorHoraBaseCentavos: 500000, milesimas: 100000, importeCentavos: 4000000,
      vigenteDesde: "2020-01-01", fechas: ["2026-12-25"],
    }]);
    expect(resultado.importeTotalCentavos).toBe(4000000);
    expect(resultado.advertencias).toEqual([]);
  });

  it("el tramo 22:00–04:00 atribuye al feriado solo 120 minutos, hasta medianoche", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      dias: [{ ...feriadoTrabajado, confirmacion: [{ desde: 1320, hasta: 240 }] }],
    }));
    expect(resultado.detallePorCaso[0]).toMatchObject({ minutos: 120, horas: 2, importeCentavos: 1000000 });
  });

  it("mensual: el valor hora es el básico dividido por el divisor de la categoría (RN-LIQ-45)", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      modalidad: "MENSUAL", precioCentavos: 96000000, divisorHoras: 200, dias: [feriadoTrabajado],
    }));
    // Valor hora $96.000 ÷ 200 = $4.800; 8 h al 100 % = $38.400.
    expect(resultado.detallePorCaso[0]).toMatchObject({
      valorHoraBaseCentavos: 480000, importeCentavos: 3840000,
    });
  });

  it("mensual sin divisor: el feriado trabajado no se calcula y queda la advertencia, sin inventar divisor", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      modalidad: "MENSUAL", precioCentavos: 96000000, divisorHoras: null, dias: [feriadoTrabajado],
    }));
    expect(resultado.detallePorCaso).toEqual([]);
    expect(resultado.importeTotalCentavos).toBe(0);
    expect(resultado.advertencias).toEqual([
      { codigo: "FER-PAGO-SIN-DIVISOR", fecha: "2026-12-25", caso: "FERIADO_TRABAJADO" },
    ]);
  });
});

/** TK-103 · RN-LIQ-53: feriado nacional no trabajado del horario paga las horas programadas. */
describe("TK-103 · RN-LIQ-53: feriado nacional no trabajado", () => {
  const feriadoSinConfirmar = {
    fecha: "2026-12-25", tipo: "FERIADO_NACIONAL" as const, confirmacion: null,
  };

  it("horaria sin confirmación: paga lo programado sin la excepción de feriado (8 h × $5.000 al 100 %)", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({ dias: [feriadoSinConfirmar] }));
    expect(resultado.detallePorCaso).toEqual([{
      caso: "FERIADO_NO_TRABAJADO", minutos: 480, horas: 8,
      valorHoraBaseCentavos: 500000, milesimas: 100000, importeCentavos: 4000000,
      vigenteDesde: "2020-01-01", fechas: ["2026-12-25"],
    }]);
  });

  it("confirmada sin trabajo equivale a no trabajado a efectos del pago", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      dias: [{ ...feriadoSinConfirmar, confirmacion: [] }],
    }));
    expect(resultado.detallePorCaso[0]?.caso).toBe("FERIADO_NO_TRABAJADO");
    expect(resultado.detallePorCaso[0]?.importeCentavos).toBe(4000000);
  });

  it("al mensual no se le agrega nada por el feriado no trabajado", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      modalidad: "MENSUAL", precioCentavos: 96000000, divisorHoras: null, dias: [feriadoSinConfirmar],
    }));
    expect(resultado.detallePorCaso).toEqual([]);
    expect(resultado.advertencias).toEqual([]);
  });

  it("sin horario no hay horas programadas que pagar", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({ horarios: [], dias: [feriadoSinConfirmar] }));
    expect(resultado.detallePorCaso).toEqual([]);
  });
});

/** TK-103 · RN-LIQ-54: día no laborable con la marca paga; trabajado paga su porcentaje (0 inicial = sin detalle). */
describe("TK-103 · RN-LIQ-54: día no laborable", () => {
  const noLaborable = (pagaSiNoTrabaja: boolean) => ({
    fecha: "2026-12-24", tipo: "DIA_NO_LABORABLE" as const, pagaSiNoTrabaja, confirmacion: null,
  });

  it("no trabajado con marca: la horaria cobra las horas programadas al porcentaje configurado", () => {
    // 2026-12-24 es jueves con jornada 09:00–17:00 y sin excepción propia.
    const resultado = calcularPagoDiasEspeciales(entrada({ dias: [noLaborable(true)] }));
    expect(resultado.detallePorCaso[0]).toMatchObject({
      caso: "NO_LABORABLE_NO_TRABAJADO", minutos: 480, importeCentavos: 4000000,
    });
  });

  it("no trabajado sin marca no cobra nada y no deja advertencia", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({ dias: [noLaborable(false)] }));
    expect(resultado.detallePorCaso).toEqual([]);
    expect(resultado.advertencias).toEqual([]);
  });

  it("trabajado con el porcentaje inicial 0 % no genera detalle", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      dias: [{
        fecha: "2026-12-24", tipo: "DIA_NO_LABORABLE" as const, pagaSiNoTrabaja: false,
        confirmacion: [{ desde: 540, hasta: 780 }],
      }],
    }));
    expect(resultado.detallePorCaso).toEqual([]);
    expect(resultado.importeTotalCentavos).toBe(0);
  });

  it("trabajado con un porcentaje mayor que cero paga solo el adicional de ese porcentaje", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      porcentajes: porcentajes.map((p) => p.caso === "NO_LABORABLE_TRABAJADO"
        ? { ...p, milesimas: 50000 } : p),
      dias: [{
        fecha: "2026-12-24", tipo: "DIA_NO_LABORABLE" as const, pagaSiNoTrabaja: true,
        confirmacion: [{ desde: 540, hasta: 780 }],
      }],
    }));
    // 4 h × $5.000 × 50 % = $10.000.
    expect(resultado.detallePorCaso).toEqual([{
      caso: "NO_LABORABLE_TRABAJADO", minutos: 240, horas: 4,
      valorHoraBaseCentavos: 500000, milesimas: 50000, importeCentavos: 1000000,
      vigenteDesde: "2020-01-01", fechas: ["2026-12-24"],
    }]);
  });
});

/** TK-103 · RN-LIQ-55: detalle por caso, redondeo half-up una vez por rubro y casos sin porcentaje. */
describe("TK-103 · RN-LIQ-55: agrupación por caso, redondeo y faltantes", () => {
  it("agrupa dos feriados trabajados en un solo rubro por caso y redondea una vez", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      dias: [
        { fecha: "2026-12-25", tipo: "FERIADO_NACIONAL", confirmacion: [{ desde: 540, hasta: 600 }] },
        { fecha: "2026-12-28", tipo: "FERIADO_NACIONAL", confirmacion: [{ desde: 540, hasta: 600 }] },
      ],
    }));
    expect(resultado.detallePorCaso).toHaveLength(1);
    expect(resultado.detallePorCaso[0]).toMatchObject({ minutos: 120, horas: 2, importeCentavos: 1000000 });
    expect(resultado.detallePorCaso[0]?.fechas).toEqual(["2026-12-25", "2026-12-28"]);
  });

  it("sin porcentaje vigente en la fecha del día no paga ese caso y avisa", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      porcentajes: porcentajes.filter((p) => p.caso !== "FERIADO_TRABAJADO"),
      dias: [{
        fecha: "2026-12-25", tipo: "FERIADO_NACIONAL",
        confirmacion: [{ desde: 540, hasta: 1020 }],
      }],
    }));
    expect(resultado.detallePorCaso).toEqual([]);
    expect(resultado.advertencias).toEqual([
      { codigo: "FER-PAGO-SIN-PORCENTAJE", fecha: "2026-12-25", caso: "FERIADO_TRABAJADO" },
    ]);
  });

  it("un porcentaje que cambia a mitad del período separa el rubro por porcentaje aplicado", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      porcentajes: [
        { caso: "FERIADO_TRABAJADO", milesimas: 100000, vigenteDesde: "2020-01-01", vigenteHasta: "2026-12-24" },
        { caso: "FERIADO_TRABAJADO", milesimas: 200000, vigenteDesde: "2026-12-25", vigenteHasta: null },
      ],
      dias: [
        { fecha: "2026-12-24", tipo: "FERIADO_NACIONAL", confirmacion: [{ desde: 540, hasta: 1020 }] },
        { fecha: "2026-12-25", tipo: "FERIADO_NACIONAL", confirmacion: [{ desde: 540, hasta: 1020 }] },
      ],
    }));
    expect(resultado.detallePorCaso.map((d) => [d.milesimas, d.importeCentavos])).toEqual([
      [100000, 4000000],
      [200000, 8000000],
    ]);
    expect(resultado.importeTotalCentavos).toBe(12000000);
  });

  it("los días fuera del período no entran al cálculo", () => {
    const resultado = calcularPagoDiasEspeciales(entrada({
      dias: [{
        fecha: "2026-11-25", tipo: "FERIADO_NACIONAL",
        confirmacion: [{ desde: 540, hasta: 1020 }],
      }],
    }));
    expect(resultado.detallePorCaso).toEqual([]);
  });
});
