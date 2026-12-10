import { describe, expect, it } from "vitest";
import {
  validarExcepcionHorario,
  validarVigenciaHorario,
  type ExcepcionHorario,
  type ReglaMensual,
  type ReglaSemanal,
  type Tramo,
  type VigenciaHorario,
} from "./Horario";

const t = (desde: number, hasta: number): Tramo => ({ desde, hasta });

const vigencia = (datos: Partial<VigenciaHorario> = {}): VigenciaHorario => ({
  vigenteDesde: "2026-01-05",
  vigenteHasta: null,
  semanasCiclo: 1,
  reglasSemanales: [
    { diaSemana: 1, semanaCiclo: 1, tramos: [t(540, 1020)] },
  ],
  reglasMensuales: [],
  excepciones: [],
  ...datos,
});

describe("validarVigenciaHorario", () => {
  it("RN-HOR-02: acepta una vigencia completa y la devuelve normalizada", () => {
    const datos = vigencia({
      reglasMensuales: [{ diaSemana: 6, ocurrencia: 2, tramos: [t(480, 780)] }],
      excepciones: [{ fecha: "2026-01-06", sinJornada: true, tramos: [] }],
    });
    expect(validarVigenciaHorario(datos)).toEqual(datos);
  });

  it.each(["2026-13-01", "05/01/2026", "", "2026-1-5"])(
    "RN-HOR-01: rechaza la fecha de inicio inválida %s",
    (vigenteDesde) => {
      expect(() => validarVigenciaHorario(vigencia({ vigenteDesde })))
        .toThrow(expect.objectContaining({ codigo: "HOR-FECHA-INVALIDA" }));
    },
  );

  it("RN-HOR-01: rechaza una vigencia que termina antes de empezar", () => {
    expect(() => validarVigenciaHorario(vigencia({ vigenteDesde: "2026-02-10", vigenteHasta: "2026-02-09" })))
      .toThrow(expect.objectContaining({ codigo: "HOR-VIGENCIA-INVALIDA" }));
  });

  it.each([0, -1, 27, 1.5, Number.NaN])("RN-HOR-04: rechaza el ciclo de %s semanas", (semanasCiclo) => {
    expect(() => validarVigenciaHorario(vigencia({ semanasCiclo })))
      .toThrow(expect.objectContaining({ codigo: "HOR-CICLO-INVALIDO" }));
  });

  it.each([
    { desde: 1440, hasta: 1020 },
    { desde: 540, hasta: 0 },
    { desde: 540, hasta: 540 },
    { desde: -30, hasta: 600 },
    { desde: 540, hasta: 1441 },
  ])("RN-HOR-02: rechaza el tramo %j", (tramo) => {
    expect(() => validarVigenciaHorario(vigencia({ reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [tramo] }] })))
      .toThrow(expect.objectContaining({ codigo: "HOR-TRAMO-INVALIDO" }));
  });

  it.each([0, 8, 2.5])("RN-HOR-02: rechaza la regla semanal del día %s", (diaSemana) => {
    expect(() => validarVigenciaHorario(vigencia({ reglasSemanales: [{ diaSemana, semanaCiclo: 1, tramos: [t(540, 720)] }] })))
      .toThrow(expect.objectContaining({ codigo: "HOR-REGLA-INVALIDA" }));
  });

  it("RN-HOR-04: rechaza una regla semanal fuera del ciclo", () => {
    const semanal: ReglaSemanal = { diaSemana: 3, semanaCiclo: 3, tramos: [t(540, 720)] };
    expect(() => validarVigenciaHorario(vigencia({ semanasCiclo: 2, reglasSemanales: [semanal] })))
      .toThrow(expect.objectContaining({ codigo: "HOR-REGLA-INVALIDA" }));
  });

  it("RN-HOR-05: rechaza una ocurrencia mensual fuera de 1 a 5", () => {
    const mensual: ReglaMensual = { diaSemana: 6, ocurrencia: 6, tramos: [t(480, 780)] };
    expect(() => validarVigenciaHorario(vigencia({ reglasMensuales: [mensual] })))
      .toThrow(expect.objectContaining({ codigo: "HOR-REGLA-INVALIDA" }));
  });

  it("RN-HOR-02: rechaza dos reglas semanales del mismo día y semana del ciclo", () => {
    const semanal: ReglaSemanal = { diaSemana: 1, semanaCiclo: 1, tramos: [t(540, 720)] };
    expect(() => validarVigenciaHorario(vigencia({ reglasSemanales: [semanal, semanal] })))
      .toThrow(expect.objectContaining({ codigo: "HOR-REGLA-DUPLICADA" }));
  });

  it("RN-HOR-05: rechaza dos reglas mensuales de la misma ocurrencia", () => {
    const mensual: ReglaMensual = { diaSemana: 6, ocurrencia: 2, tramos: [t(480, 780)] };
    expect(() => validarVigenciaHorario(vigencia({ reglasMensuales: [mensual, mensual] })))
      .toThrow(expect.objectContaining({ codigo: "HOR-REGLA-DUPLICADA" }));
  });

  it("RN-HOR-08: rechaza una excepción fuera de la vigencia", () => {
    const excepciones: ExcepcionHorario[] = [{ fecha: "2026-03-01", sinJornada: true, tramos: [] }];
    expect(() => validarVigenciaHorario(vigencia({ vigenteHasta: "2026-02-28", excepciones })))
      .toThrow(expect.objectContaining({ codigo: "HOR-EXCEPCION-INVALIDA" }));
  });

  it("RN-HOR-08: rechaza una excepción con jornada sin tramos o sin jornada con tramos", () => {
    expect(() => validarExcepcionHorario({ fecha: "2026-01-06", sinJornada: false, tramos: [] }, "2026-01-05", null))
      .toThrow(expect.objectContaining({ codigo: "HOR-EXCEPCION-INVALIDA" }));
    expect(() => validarExcepcionHorario({ fecha: "2026-01-06", sinJornada: true, tramos: [t(540, 720)] }, "2026-01-05", null))
      .toThrow(expect.objectContaining({ codigo: "HOR-EXCEPCION-INVALIDA" }));
  });

  it("RN-HOR-08: rechaza dos excepciones de la misma fecha", () => {
    const excepciones: ExcepcionHorario[] = [
      { fecha: "2026-01-06", sinJornada: true, tramos: [] },
      { fecha: "2026-01-06", sinJornada: true, tramos: [] },
    ];
    expect(() => validarVigenciaHorario(vigencia({ excepciones })))
      .toThrow(expect.objectContaining({ codigo: "HOR-EXCEPCION-DUPLICADA" }));
  });
});
