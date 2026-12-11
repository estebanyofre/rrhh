import { describe, expect, it } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import {
  evaluarCobertura,
  validarGrupoCobertura,
  type EntradaCobertura,
  type GrupoCobertura,
} from "./CoberturaVacacional";

const S = idDe<"Empleado">(1); // gomero solicitante
const O = idDe<"Empleado">(2); // otro gomero

const grupoGomeros: GrupoCobertura = { nombre: "Gomeros", minimo: 1, integrantes: [S, O] };

/** Jornadas programadas L-V (2027-01-04 a 2027-01-08 son L-V; 09-10 fin de semana). */
const semanaLaboral = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"];

const entradas = (datos: Partial<EntradaCobertura> = {}): EntradaCobertura => ({
  grupo: grupoGomeros,
  desde: "2027-01-04",
  hasta: "2027-01-08",
  jornadasPorIntegrante: [
    { empleadoId: S, fechas: semanaLaboral },
    { empleadoId: O, fechas: semanaLaboral },
  ],
  aprobadas: [],
  pendientes: [],
  solicitante: S,
  ...datos,
});

describe("evaluarCobertura (RN-VAC-14/15)", () => {
  it("sin vacaciones del grupo no hay advertencia", () => {
    const advertencia = evaluarCobertura(entradas());
    expect(advertencia.fechasBajoMinimo).toEqual([]);
    expect(advertencia.fechasConPendientes).toEqual([]);
  });

  it("RN-VAC-14: las vacaciones aprobadas cuentan por jornada programada", () => {
    // El 06/01: el solicitante pide y el otro gomero esta aprobado -> 0 de 2.
    // El 07/01: solo el solicitante fuera -> 1 disponible (minimo 1): sin conflicto.
    const propuesta = evaluarCobertura({
      ...entradas(),
      aprobadas: [{ empleadoId: O, fechaDesde: "2027-01-06", fechaHasta: "2027-01-06" }],
    });
    expect(propuesta.fechasBajoMinimo).toEqual(["2027-01-06"]);
    expect(propuesta.disponiblesMinimos).toBe(0);

    const conOtro = evaluarCobertura({
      ...entradas(),
      aprobadas: [
        { empleadoId: O, fechaDesde: "2027-01-06", fechaHasta: "2027-01-06" },
        { empleadoId: O, fechaDesde: "2027-01-07", fechaHasta: "2027-01-07" },
      ],
    });
    expect(conOtro.fechasBajoMinimo).toEqual(["2027-01-06", "2027-01-07"]);
    expect(conOtro.disponiblesMinimos).toBe(0);
  });

  it("RN-VAC-14: las fechas sin jornada programada no cuentan para la cobertura", () => {
    const propuesta = evaluarCobertura({
      ...entradas({ desde: "2027-01-09", hasta: "2027-01-10" }),
      aprobadas: [{ empleadoId: O, fechaDesde: "2027-01-09", fechaHasta: "2027-01-10" }],
    });
    expect(propuesta.fechasBajoMinimo).toEqual([]);
  });

  it("RN-VAC-15: las solicitudes pendientes de integrantes advierten sin bloquear", () => {
    const propuesta = evaluarCobertura({
      ...entradas(),
      pendientes: [{ empleadoId: O, fechaDesde: "2027-01-06", fechaHasta: "2027-01-08" }],
    });
    expect(propuesta.fechasBajoMinimo).toEqual([]); // pendientes no cuentan para el minimo
    expect(propuesta.fechasConPendientes).toEqual(["2027-01-06", "2027-01-07", "2027-01-08"]);
  });

  it("RN-VAC-15: la advertencia solo cubre fechas con jornada dentro del rango pedido", () => {
    const propuesta = evaluarCobertura({
      ...entradas(),
      pendientes: [{ empleadoId: O, fechaDesde: "2027-01-09", fechaHasta: "2027-01-10" }],
    });
    expect(propuesta.fechasConPendientes).toEqual([]); // fin de semana sin jornada
  });

  it("RN-VAC-13/15: un solicitante que no es integrante del grupo no afecta su cobertura", () => {
    const X = idDe<"Empleado">(9);
    const propuesta = evaluarCobertura({
      ...entradas({ solicitante: X }),
      aprobadas: [{ empleadoId: X, fechaDesde: "2027-01-06", fechaHasta: "2027-01-07" }],
    });
    expect(propuesta.fechasBajoMinimo).toEqual([]);
  });

  it("RN-VAC-14: las fechas del rango son inclusivas (desde y hasta cuentan)", () => {
    const propuesta = evaluarCobertura({
      ...entradas(),
      aprobadas: [
        { empleadoId: O, fechaDesde: "2027-01-04", fechaHasta: "2027-01-04" },
        { empleadoId: O, fechaDesde: "2027-01-08", fechaHasta: "2027-01-08" },
      ],
    });
    expect(propuesta.fechasBajoMinimo).toEqual(["2027-01-04", "2027-01-08"]);
  });
});

describe("validarGrupoCobertura (RN-VAC-13)", () => {
  const grupo = (): GrupoCobertura => ({
    nombre: "Gomeros",
    minimo: 1,
    integrantes: [S, idDe<"Empleado">(2)],
  });

  it("acepta un grupo válido y recorta el nombre", () => {
    expect(validarGrupoCobertura({ ...grupo(), nombre: "  Gomeros  " })).toEqual({
      nombre: "Gomeros", minimo: 1, integrantes: [S, idDe<"Empleado">(2)],
    });
  });

  it.each(["", "   "])("rechaza el nombre vacío %s", (nombre) => {
    expect(() => validarGrupoCobertura({ ...grupo(), nombre }))
      .toThrow(expect.objectContaining({ codigo: "VAC-GRUPO-NOMBRE-REQUERIDO" }));
  });

  it.each([0, -1, 1.5, Number.NaN])("rechaza la cobertura mínima inválida %s", (minimo) => {
    expect(() => validarGrupoCobertura({ ...grupo(), minimo }))
      .toThrow(expect.objectContaining({ codigo: "VAC-GRUPO-MINIMO-INVALIDO" }));
  });

  it("rechaza integrantes duplicados", () => {
    expect(() => validarGrupoCobertura({ ...grupo(), integrantes: [S, idDe<"Empleado">(2), S] }))
      .toThrow(expect.objectContaining({ codigo: "VAC-GRUPO-INTEGRANTES-DUPLICADOS" }));
  });

  it("rechaza un grupo sin integrantes", () => {
    expect(() => validarGrupoCobertura({ ...grupo(), integrantes: [] }))
      .toThrow(expect.objectContaining({ codigo: "VAC-GRUPO-INTEGRANTES-VACIOS" }));
  });
});
