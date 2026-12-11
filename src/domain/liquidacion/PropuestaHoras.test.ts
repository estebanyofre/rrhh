import { describe, expect, it } from "vitest";
import type { JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import {
  calcularPropuestaHoras,
  tipoDeRecargo,
  type AdicionalParaHoras,
  type FaltaParaHoras,
  type RecargoVigente,
} from "./PropuestaHoras";

const t = (desde: number, hasta: number) => ({ desde, hasta });

/** Lunes a viernes de 09:00 a 17:00 con pausa (420 min); sábado y domingo sin jornada. */
const semanaLaboral: JornadaFecha[] = [
  { fecha: "2026-12-07", fuente: "SEMANAL", tramos: [t(540, 720), t(780, 1020)], minutos: 420, minutosAlDiaSiguiente: 0 },
  { fecha: "2026-12-08", fuente: "SEMANAL", tramos: [t(540, 720), t(780, 1020)], minutos: 420, minutosAlDiaSiguiente: 0 },
  { fecha: "2026-12-09", fuente: "SEMANAL", tramos: [t(540, 720), t(780, 1020)], minutos: 420, minutosAlDiaSiguiente: 0 },
  { fecha: "2026-12-10", fuente: "SEMANAL", tramos: [t(540, 720), t(780, 1020)], minutos: 420, minutosAlDiaSiguiente: 0 },
  { fecha: "2026-12-11", fuente: "SEMANAL", tramos: [t(540, 720), t(780, 1020)], minutos: 420, minutosAlDiaSiguiente: 0 },
  { fecha: "2026-12-12", fuente: null, tramos: [], minutos: 0, minutosAlDiaSiguiente: 0 },
  { fecha: "2026-12-13", fuente: null, tramos: [], minutos: 0, minutosAlDiaSiguiente: 0 },
];

const recargos: readonly RecargoVigente[] = [
  { tipo: "HABIL", milesimas: 50000 },
  { tipo: "SABADO", milesimas: 100000 },
  { tipo: "DOMINGO", milesimas: 100000 },
  { tipo: "FERIADO", milesimas: 100000 },
];

const falta = (datos: Partial<FaltaParaHoras> = {}): FaltaParaHoras => ({
  fechaDesde: "2026-12-10",
  fechaHasta: "2026-12-10",
  descuentaSueldo: true,
  estadoJustificacion: "SIN_JUSTIFICAR",
  ...datos,
});

const sinSemana = { jornadas: semanaLaboral, faltas: [], adicionales: [] as AdicionalParaHoras[], vacaciones: [], feriados: [] as string[], recargos };

describe("calcularPropuestaHoras", () => {
  it("RN-LIQ-27: la propuesta de la semana completa es el total programado en horas decimales", () => {
    const propuesta = calcularPropuestaHoras(sinSemana);
    expect(propuesta.minutosPagables).toBe(2100); // 5 días × 420
    expect(propuesta.horasPropuestas).toBe(35);
  });

  it("RN-LIQ-28 · RN-FAL-04: la falta injustificada con descuento quita las horas de su fecha", () => {
    const propuesta = calcularPropuestaHoras({ ...sinSemana, faltas: [falta()] });
    const jueves = propuesta.fechas.find((f) => f.fecha === "2026-12-10")!;
    expect(jueves.pagables).toBe(0);
    expect(jueves.motivoNoPagable).toContain("FALTA");
    expect(propuesta.minutosPagables).toBe(1680);
  });

  it("RN-LIQ-28 · RN-FAL-04: la falta justificada mantiene las horas pagables", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana, faltas: [falta({ estadoJustificacion: "JUSTIFICADA" })],
    });
    expect(propuesta.minutosPagables).toBe(2100);
  });

  it("RN-LIQ-28 · RN-FAL-04: la falta de tipo sin descuento mantiene horas aunque siga pendiente", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana, faltas: [falta({ descuentaSueldo: false, estadoJustificacion: "PENDIENTE_REVISION" })],
    });
    expect(propuesta.minutosPagables).toBe(2100);
  });

  it("RN-LIQ-28: la falta rechazada vuelve a quitar las horas pagables", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana, faltas: [falta({ estadoJustificacion: "RECHAZADA" })],
    });
    expect(propuesta.minutosPagables).toBe(1680);
  });

  it("RN-LIQ-27: las vacaciones aprobadas mantienen las horas programadas pagables", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana, vacaciones: [{ fechaDesde: "2026-12-07", fechaHasta: "2026-12-08" }],
    });
    const lunes = propuesta.fechas.find((f) => f.fecha === "2026-12-07")!;
    expect(lunes.pagables).toBe(420);
    expect(lunes.enVacaciones).toBe(true);
    expect(propuesta.minutosPagables).toBe(2100);
  });

  it("RN-LIQ-27: el feriado sin jornada (excepción) no suma horas y no aparece como falta", () => {
    const conFeriado: JornadaFecha[] = semanaLaboral.map((jornada) =>
      jornada.fecha === "2026-12-08"
        ? { fecha: jornada.fecha, fuente: null, tramos: [], minutos: 0, minutosAlDiaSiguiente: 0 }
        : jornada);
    const propuesta = calcularPropuestaHoras({ ...sinSemana, jornadas: conFeriado, feriados: ["2026-12-08"] });
    const feriado = propuesta.fechas.find((f) => f.fecha === "2026-12-08")!;
    expect(feriado.esFeriado).toBe(true);
    expect(feriado.pagables).toBe(0);
    expect(propuesta.minutosPagables).toBe(1680);
  });

  it("RN-LIQ-26: el adicional por tramo del sábado se reparte en hábil hasta las 13 y sábado después", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana,
      adicionales: [{ fecha: "2026-12-12", minutos: null, tramo: t(600, 840) }], // sábado 10:00 a 14:00
    });
    expect(propuesta.horasAdicionales).toBe(4);
    const porTipo = Object.fromEntries(propuesta.recargoHoras.map((r) => [r.tipo, r.horas]));
    expect(porTipo["HABIL"]).toBe(3); // 10:00 a 13:00
    expect(porTipo["SABADO"]).toBe(1); // 13:00 a 14:00
  });

  it("RN-LIQ-26: el adicional en minutos de un domingo toma el recargo domingo", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana,
      adicionales: [{ fecha: "2026-12-13", minutos: 120, tramo: null }],
    });
    expect(propuesta.recargoHoras).toEqual([{ tipo: "DOMINGO", horas: 2 }]);
  });

  it("RN-LIQ-26: el adicional en un feriado con jornada toma el recargo feriado", () => {
    const jornadasFeriado: JornadaFecha[] = [
      { fecha: "2026-12-08", fuente: "SEMANAL", tramos: [t(540, 720), t(780, 1020)], minutos: 420, minutosAlDiaSiguiente: 0 },
    ];
    const propuesta = calcularPropuestaHoras({
      jornadas: jornadasFeriado, faltas: [], feriados: ["2026-12-08"], vacaciones: [],
      adicionales: [{ fecha: "2026-12-08", minutos: 60, tramo: null }], recargos,
    });
    expect(propuesta.recargoHoras).toEqual([{ tipo: "FERIADO", horas: 1 }]);
    expect(propuesta.minutosPagables).toBe(420); // feriado con jornada mantiene programación
  });

  it("RN-LIQ-26: el adicional en día hábil toma el recargo hábil", () => {
    const propuesta = calcularPropuestaHoras({
      ...sinSemana,
      adicionales: [{ fecha: "2026-12-07", minutos: 90, tramo: null }],
    });
    expect(propuesta.recargoHoras).toEqual([{ tipo: "HABIL", horas: 1.5 }]);
  });

  it("RN-LIQ-29: las horas son decimales exactas (minutos ÷ 60), sin redondeo", () => {
    const propuesta = calcularPropuestaHoras({
      jornadas: [{ fecha: "2026-12-07", fuente: "SEMANAL", tramos: [t(540, 930)], minutos: 390, minutosAlDiaSiguiente: 0 }],
      faltas: [], feriados: [], vacaciones: [],
      adicionales: [{ fecha: "2026-12-08", minutos: 100, tramo: null }], recargos,
    });
    expect(propuesta.horasPagables).toBe(6.5);
    expect(propuesta.horasAdicionales).toBe(100 / 60);
    expect(propuesta.horasPropuestas).toBe(390 / 60 + 100 / 60);
  });

  it("RN-LIQ-29: un tramo adicional que cruza medianoche reparte minutos entre las dos fechas", () => {
    const propuesta = calcularPropuestaHoras({
      jornadas: [], faltas: [], feriados: [], vacaciones: [], recargos,
      adicionales: [{ fecha: "2026-12-11", minutos: null, tramo: t(1260, 300) }], // viernes 21:00 a sábado 05:00
    });
    const porTipo = Object.fromEntries(propuesta.recargoHoras.map((r) => [r.tipo, r.horas]));
    expect(porTipo["HABIL"]).toBe(8); // 21:00 a 24:00 del viernes (3) + madrugada del sábado antes de las 13 (5)
    expect(porTipo["SABADO"]).toBeUndefined(); // el sábado recarga desde las 13:00
  });
});

describe("tipoDeRecargo", () => {
  it("RN-LIQ-26: clasifica por fecha y minuto (domingo, feriado, sábado desde 13, hábil)", () => {
    expect(tipoDeRecargo("2026-12-13", 600, ["2026-12-13"], false)).toBe("DOMINGO");
    expect(tipoDeRecargo("2026-12-08", 600, ["2026-12-08"], false)).toBe("FERIADO");
    expect(tipoDeRecargo("2026-12-12", 600, [], false)).toBe("HABIL");
    expect(tipoDeRecargo("2026-12-12", 780, [], false)).toBe("SABADO");
    expect(tipoDeRecargo("2026-12-12", 779, [], false)).toBe("HABIL");
    expect(tipoDeRecargo("2026-12-07", 600, [], false)).toBe("HABIL");
  });
});
