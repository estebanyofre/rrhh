import { describe, expect, it } from "vitest";
import {
  calcularJornadasProgramadas,
  totalMinutosProgramados,
  type JornadaFecha,
  type Tramo,
  type VigenciaHorario,
} from "./JornadasProgramadas";

const t = (desde: number, hasta: number): Tramo => ({ desde, hasta });

/** Lunes a viernes de 09:00 a 17:00 con pausa de 12:00 a 13:00. */
const administrativo = (datos: Partial<VigenciaHorario> = {}): VigenciaHorario => ({
  vigenteDesde: "2026-01-05", // lunes
  vigenteHasta: null,
  semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana,
    semanaCiclo: 1,
    tramos: [t(540, 720), t(780, 1020)],
  })),
  reglasMensuales: [],
  excepciones: [],
  ...datos,
});

const porFecha = (jornadas: readonly JornadaFecha[], fecha: string): JornadaFecha => {
  const jornada = jornadas.find((j) => j.fecha === fecha);
  if (!jornada) throw new Error(`Falta la jornada de ${fecha}`);
  return jornada;
};

describe("calcularJornadasProgramadas", () => {
  it("RN-HOR-02: suma los tramos del día y las pausas no cuentan", () => {
    const lunes = porFecha(calcularJornadasProgramadas({
      horarios: [administrativo()],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-05",
    }), "2026-01-05");
    expect(lunes.tramos).toEqual([t(540, 720), t(780, 1020)]);
    expect(lunes.minutos).toBe(420); // 180 de mañana + 240 de tarde; la pausa no cuenta
    expect(lunes.minutosAlDiaSiguiente).toBe(0);
  });

  it("RN-HOR-02: los días sin regla semanal no tienen jornada", () => {
    const jornadas = calcularJornadasProgramadas({
      horarios: [administrativo()],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-10",
      hasta: "2026-01-11",
    });
    expect(jornadas.map((j) => j.minutos)).toEqual([0, 0]);
    expect(jornadas.every((j) => j.fuente === null)).toBe(true);
  });

  it("RN-HOR-03: un turno que cruza medianoche reparte los minutos entre las dos fechas", () => {
    const turnoNoche: VigenciaHorario = {
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [t(1260, 300)] }], // 21:00 a 05:00
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [turnoNoche],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-06",
    });
    expect(porFecha(jornadas, "2026-01-05").minutos).toBe(180); // 21:00 a 24:00
    expect(porFecha(jornadas, "2026-01-05").minutosAlDiaSiguiente).toBe(300); // 00:00 a 05:00
    expect(porFecha(jornadas, "2026-01-06").minutos).toBe(300); // hereda del turno del lunes
    expect(totalMinutosProgramados(jornadas)).toBe(480);
  });

  it("RN-HOR-03: un tramo que termina a las 24:00 no cruza medianoche", () => {
    const turno: VigenciaHorario = {
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [t(1260, 1440)] }],
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [turno],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-06",
    });
    expect(porFecha(jornadas, "2026-01-05").minutos).toBe(180);
    expect(porFecha(jornadas, "2026-01-05").minutosAlDiaSiguiente).toBe(0);
    expect(porFecha(jornadas, "2026-01-06").minutos).toBe(0);
  });

  it("RN-HOR-03: el día siguiente suma el tramo cruzado más su propia jornada", () => {
    const turno: VigenciaHorario = {
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [
        { diaSemana: 1, semanaCiclo: 1, tramos: [t(1260, 300)] },
        { diaSemana: 2, semanaCiclo: 1, tramos: [t(540, 1020)] },
      ],
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [turno],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-06",
      hasta: "2026-01-06",
    });
    expect(porFecha(jornadas, "2026-01-06").minutos).toBe(780); // 300 del turno del lunes + 480 del martes
  });

  it("RN-HOR-03: cuenta el tramo cruzado que llega del día anterior al rango pedido", () => {
    const turno: VigenciaHorario = {
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [t(1260, 300)] }],
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [turno],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-06",
      hasta: "2026-01-06",
    });
    expect(porFecha(jornadas, "2026-01-06").minutos).toBe(300);
  });

  it("RN-HOR-04: el ciclo de dos semanas queda anclado a la fecha de inicio de la vigencia", () => {
    const rotativo: VigenciaHorario = {
      vigenteDesde: "2026-01-05", // lunes, ancla
      vigenteHasta: null,
      semanasCiclo: 2,
      reglasSemanales: [
        { diaSemana: 1, semanaCiclo: 1, tramos: [t(360, 840)] }, // lunes de mañana 06:00-14:00
        { diaSemana: 1, semanaCiclo: 2, tramos: [t(840, 1320)] }, // lunes de tarde 14:00-22:00
      ],
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [rotativo],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-19",
    });
    expect(porFecha(jornadas, "2026-01-05").minutos).toBe(480); // semana 1
    expect(porFecha(jornadas, "2026-01-12").minutos).toBe(480); // semana 2
    expect(porFecha(jornadas, "2026-01-19").minutos).toBe(480); // semana 1 otra vez
    expect(porFecha(jornadas, "2026-01-05").tramos).toEqual([t(360, 840)]);
    expect(porFecha(jornadas, "2026-01-12").tramos).toEqual([t(840, 1320)]);
  });

  it("RN-HOR-04: el ciclo sigue correcto al cruzar mes y año", () => {
    const rotativo: VigenciaHorario = {
      vigenteDesde: "2026-12-21", // lunes, ancla
      vigenteHasta: null,
      semanasCiclo: 2,
      reglasSemanales: [
        { diaSemana: 1, semanaCiclo: 1, tramos: [t(360, 840)] },
        { diaSemana: 1, semanaCiclo: 2, tramos: [t(840, 1320)] },
      ],
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [rotativo],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-12-21",
      hasta: "2027-01-04",
    });
    expect(porFecha(jornadas, "2026-12-21").tramos).toEqual([t(360, 840)]); // semana 1
    expect(porFecha(jornadas, "2026-12-28").tramos).toEqual([t(840, 1320)]); // semana 2
    expect(porFecha(jornadas, "2027-01-04").tramos).toEqual([t(360, 840)]); // semana 1 del año siguiente
  });

  it("RN-HOR-04: los sábados alternados aplican una semana sí y otra no", () => {
    const sabados: VigenciaHorario = {
      vigenteDesde: "2026-01-05", // lunes
      vigenteHasta: null,
      semanasCiclo: 2,
      reglasSemanales: [{ diaSemana: 6, semanaCiclo: 1, tramos: [t(480, 780)] }],
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [sabados],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-10",
      hasta: "2026-01-24",
    });
    expect(porFecha(jornadas, "2026-01-10").minutos).toBe(300); // sábado de la semana 1
    expect(porFecha(jornadas, "2026-01-17").minutos).toBe(0); // sábado de la semana 2
    expect(porFecha(jornadas, "2026-01-24").minutos).toBe(300); // vuelve la semana 1
  });

  it("RN-HOR-05: la regla mensual aplica en el n-ésimo día de semana del mes", () => {
    const mensual: VigenciaHorario = {
      vigenteDesde: "2026-01-01",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 6, semanaCiclo: 1, tramos: [t(480, 720)] }],
      reglasMensuales: [{ diaSemana: 6, ocurrencia: 2, tramos: [t(480, 780)] }], // segundo sábado 08:00-13:00
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [mensual],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-03",
      hasta: "2026-01-31",
    });
    expect(porFecha(jornadas, "2026-01-03").tramos).toEqual([t(480, 720)]); // primer sábado: regla semanal
    expect(porFecha(jornadas, "2026-01-10").tramos).toEqual([t(480, 780)]); // segundo sábado: regla mensual
    expect(porFecha(jornadas, "2026-01-10").fuente).toBe("MENSUAL");
    expect(porFecha(jornadas, "2026-01-17").tramos).toEqual([t(480, 720)]);
    expect(porFecha(jornadas, "2026-01-31").tramos).toEqual([t(480, 720)]); // quinto sábado: semanal
  });

  it("RN-HOR-05: la ocurrencia que no existe en el mes no aplica y el ciclo continúa en el mes siguiente", () => {
    const mensual: VigenciaHorario = {
      vigenteDesde: "2026-01-01",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [],
      reglasMensuales: [{ diaSemana: 6, ocurrencia: 5, tramos: [t(480, 720)] }], // quinto sábado
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [mensual],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-03",
      hasta: "2026-03-31",
    });
    expect(porFecha(jornadas, "2026-01-31").minutos).toBe(240); // enero sí tiene quinto sábado
    expect(porFecha(jornadas, "2026-02-07").minutos).toBe(0); // febrero tiene cuatro sábados
    expect(porFecha(jornadas, "2026-02-28").minutos).toBe(0);
    expect(porFecha(jornadas, "2026-03-28").minutos).toBe(0); // marzo también tiene cuatro
  });

  it("RN-HOR-06: para cada fecha la jornada proviene de una sola regla: excepción, mensual o semanal", () => {
    const mixto: VigenciaHorario = {
      vigenteDesde: "2026-01-01",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 6, semanaCiclo: 1, tramos: [t(480, 720)] }],
      reglasMensuales: [{ diaSemana: 6, ocurrencia: 2, tramos: [t(480, 780)] }],
      excepciones: [{ fecha: "2026-01-10", sinJornada: false, tramos: [t(600, 660)] }],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [mixto],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-03",
      hasta: "2026-01-10",
    });
    expect(porFecha(jornadas, "2026-01-03").fuente).toBe("SEMANAL");
    expect(porFecha(jornadas, "2026-01-10").fuente).toBe("EXCEPCION");
    expect(porFecha(jornadas, "2026-01-10").tramos).toEqual([t(600, 660)]);
    expect(porFecha(jornadas, "2026-01-10").minutos).toBe(60);
  });

  it("RN-HOR-08: la excepción de feriado quita la jornada del día", () => {
    const conFeriado: VigenciaHorario = administrativo({
      excepciones: [{ fecha: "2026-01-06", sinJornada: true, tramos: [] }],
    });
    const jornadas = calcularJornadasProgramadas({
      horarios: [conFeriado],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-07",
    });
    expect(porFecha(jornadas, "2026-01-05").minutos).toBe(420);
    expect(porFecha(jornadas, "2026-01-06").minutos).toBe(0);
    expect(porFecha(jornadas, "2026-01-06").fuente).toBe("EXCEPCION");
    expect(porFecha(jornadas, "2026-01-07").minutos).toBe(420);
  });

  it("RN-HOR-07: no calcula jornadas fuera de las fechas activas del legajo", () => {
    const jornadas = calcularJornadasProgramadas({
      horarios: [administrativo()],
      fechaIngreso: "2026-01-07", // miércoles
      fechaEgreso: "2026-01-09", // viernes
      desde: "2026-01-05",
      hasta: "2026-01-12",
    });
    expect(porFecha(jornadas, "2026-01-05").minutos).toBe(0); // anterior al ingreso
    expect(porFecha(jornadas, "2026-01-06").minutos).toBe(0);
    expect(porFecha(jornadas, "2026-01-07").minutos).toBe(420);
    expect(porFecha(jornadas, "2026-01-09").minutos).toBe(420); // el egreso cuenta
    expect(porFecha(jornadas, "2026-01-10").minutos).toBe(0); // posterior al egreso
  });

  it("RN-HOR-07: los minutos cruzados que caen en una fecha inactiva no cuentan", () => {
    const turno: VigenciaHorario = {
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 5, semanaCiclo: 1, tramos: [t(1260, 300)] }], // viernes 21:00 a 05:00
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = calcularJornadasProgramadas({
      horarios: [turno],
      fechaIngreso: "2020-01-01",
      fechaEgreso: "2026-01-09", // viernes: último día activo
      desde: "2026-01-09",
      hasta: "2026-01-10",
    });
    expect(porFecha(jornadas, "2026-01-09").minutos).toBe(180);
    expect(porFecha(jornadas, "2026-01-10").minutos).toBe(0); // sábado ya sin relación
  });

  it("RN-HOR-01: un cambio a mitad de período usa la vigencia que corresponde a cada fecha", () => {
    const anterior = administrativo({ vigenteDesde: "2026-01-05", vigenteHasta: "2026-01-15" });
    const posterior = administrativo({
      vigenteDesde: "2026-01-16",
      reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
        diaSemana,
        semanaCiclo: 1,
        tramos: [t(480, 960)], // 08:00 a 16:00
      })),
    });
    const jornadas = calcularJornadasProgramadas({
      horarios: [anterior, posterior],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-14",
      hasta: "2026-01-16",
    });
    expect(porFecha(jornadas, "2026-01-14").tramos).toEqual([t(540, 720), t(780, 1020)]);
    expect(porFecha(jornadas, "2026-01-15").tramos).toEqual([t(540, 720), t(780, 1020)]);
    expect(porFecha(jornadas, "2026-01-16").tramos).toEqual([t(480, 960)]);
  });

  it("RN-HOR-09: sin horario configurado no hay jornadas programadas", () => {
    const jornadas = calcularJornadasProgramadas({
      horarios: [],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-06",
    });
    expect(jornadas.map((j) => j.minutos)).toEqual([0, 0]);
    expect(jornadas.every((j) => j.fuente === null && j.tramos.length === 0)).toBe(true);
  });

  it("RN-HOR-01: las fechas previas al inicio de la única vigencia no tienen jornada", () => {
    const jornadas = calcularJornadasProgramadas({
      horarios: [administrativo({ vigenteDesde: "2026-01-12" })],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-05",
      hasta: "2026-01-06",
    });
    expect(jornadas.map((j) => j.minutos)).toEqual([0, 0]);
  });

  it("RN-HOR-02: devuelve una jornada por cada fecha del rango, ordenada", () => {
    const jornadas = calcularJornadasProgramadas({
      horarios: [administrativo()],
      fechaIngreso: "2020-01-01",
      fechaEgreso: null,
      desde: "2026-01-09",
      hasta: "2026-01-12",
    });
    expect(jornadas.map((j) => j.fecha)).toEqual(["2026-01-09", "2026-01-10", "2026-01-11", "2026-01-12"]);
    expect(totalMinutosProgramados(jornadas)).toBe(840); // viernes y lunes laborables
  });
});
