import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearConsultarCalendario,
  crearConsultarConfirmacionFeriado,
  crearConsultarConfirmacionesFeriado,
  crearCorregirDiaCalendario,
  crearEliminarDiaCalendario,
  crearGuardarConfirmacionFeriado,
  crearGuardarDiaCalendario,
  minutosAtribuidosPorFecha,
  type ConfirmacionFeriadoVista,
  type DiaCalendarioVista,
} from "./CalendarioFeriados";

const rrhh = unUsuario({ perfil: "RRHH" });
const admin = unUsuario({ perfil: "ADMIN" });
const empleadoId = idDe<"Empleado">(7);

const diaVista: DiaCalendarioVista = {
  id: 3, fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL",
};

const confirmacionVista: ConfirmacionFeriadoVista = {
  confirmacionId: 11,
  empleadoId,
  calendarioId: 3,
  fecha: "2026-12-25",
  tipo: "FERIADO_NACIONAL",
  nombre: "Navidad",
  tramos: [{ desde: 480, hasta: 720 }],
  minutosEfectivos: 240,
  estado: "CONFIRMADA_CON_TRABAJO",
  motivo: "Turno mañana confirmado",
  confirmadoPor: rrhh.id,
  confirmadoEn: "2026-12-26T12:00:00Z",
};

/** TK-68 · RN-LIQ-47 (UC-75): cargar y mantener el calendario de la empresa. */
describe("TK-68 · UC-75: calendario por empresa", () => {
  it("RRHH guarda el feriado nacional validado y con el nombre recortado", async () => {
    const guardarDia = vi.fn();
    const caso = crearGuardarDiaCalendario({ guardarDia });
    await caso(rrhh, { fecha: "2026-12-25", nombre: "  Navidad  ", tipo: "FERIADO_NACIONAL" });
    expect(guardarDia).toHaveBeenCalledExactlyOnceWith(rrhh, {
      fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL",
    });
  });

  it("Admin también administra el calendario", async () => {
    const guardarDia = vi.fn();
    await crearGuardarDiaCalendario({ guardarDia })(admin, {
      fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE",
    });
    expect(guardarDia).toHaveBeenCalledExactlyOnceWith(admin, {
      fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE",
    });
  });

  it("un día inválido se rechaza antes de persistir", async () => {
    const guardarDia = vi.fn();
    await expect(crearGuardarDiaCalendario({ guardarDia })(rrhh, {
      fecha: "25/12/2026", nombre: "Navidad", tipo: "FERIADO_NACIONAL",
    })).rejects.toMatchObject({ codigo: "FER-CALENDARIO-FECHA-INVALIDA" });
    expect(guardarDia).not.toHaveBeenCalled();
  });

  it("corrige nombre y tipo validados y elimina el día", async () => {
    const corregirDia = vi.fn();
    const eliminarDia = vi.fn();
    await crearCorregirDiaCalendario({ corregirDia })(rrhh, 3, { nombre: "  Navidad (se traslada)  ", tipo: "DIA_NO_LABORABLE" });
    expect(corregirDia).toHaveBeenCalledExactlyOnceWith(rrhh, 3, {
      nombre: "Navidad (se traslada)", tipo: "DIA_NO_LABORABLE",
    });
    await crearEliminarDiaCalendario({ eliminarDia })(rrhh, 3);
    expect(eliminarDia).toHaveBeenCalledExactlyOnceWith(rrhh, 3);
  });

  it("consulta el calendario del rango y rechaza un rango invertido antes de leer", async () => {
    const consultarCalendario = vi.fn().mockResolvedValue([diaVista]);
    const caso = crearConsultarCalendario({ consultarCalendario });
    await expect(caso(rrhh, "2026-12-01", "2026-12-31")).resolves.toEqual([diaVista]);
    await expect(caso(rrhh, "2026-12-31", "2026-12-01"))
      .rejects.toMatchObject({ codigo: "FER-CALENDARIO-RANGO-INVALIDO" });
    expect(consultarCalendario).toHaveBeenCalledTimes(1);
  });
});

/** TK-68 · RN-LIQ-48 (UC-76): solo Administración o RRHH confirman tramos efectivos en un feriado. */
describe("TK-68 · UC-76: confirmación de tramos efectivos", () => {
  it("RRHH guarda la confirmación validada: tramos ordenados y motivo recortado", async () => {
    const guardarConfirmacion = vi.fn();
    await crearGuardarConfirmacionFeriado({ guardarConfirmacion })(rrhh, {
      empleadoId,
      calendarioId: 3,
      tramos: [{ desde: 780, hasta: 1020 }, { desde: 480, hasta: 720 }],
      motivo: "  Confirmado por parte  ",
    });
    expect(guardarConfirmacion).toHaveBeenCalledExactlyOnceWith(rrhh, {
      empleadoId,
      calendarioId: 3,
      tramos: [{ desde: 480, hasta: 720 }, { desde: 780, hasta: 1020 }],
      motivo: "Confirmado por parte",
    });
  });

  it("confirmar que no trabajó (sin tramos) también se guarda, distinto de no confirmar", async () => {
    const guardarConfirmacion = vi.fn();
    const consultarConfirmacion = vi.fn().mockResolvedValue({
      ...confirmacionVista, tramos: [], minutosEfectivos: 0, estado: "CONFIRMADA_SIN_TRABAJO",
    });
    await crearGuardarConfirmacionFeriado({ guardarConfirmacion })(rrhh, {
      empleadoId, calendarioId: 3, tramos: [], motivo: "No trabajó el feriado",
    });
    expect(guardarConfirmacion).toHaveBeenCalledExactlyOnceWith(rrhh, expect.objectContaining({ tramos: [] }));
    await expect(crearConsultarConfirmacionFeriado({ consultarConfirmacion })(rrhh, empleadoId, 3))
      .resolves.toMatchObject({ estado: "CONFIRMADA_SIN_TRABAJO", minutosEfectivos: 0 });
  });

  it("sin ninguna confirmación guardada, la consulta devuelve null", async () => {
    const consultarConfirmacion = vi.fn().mockResolvedValue(null);
    await expect(crearConsultarConfirmacionFeriado({ consultarConfirmacion })(rrhh, empleadoId, 3))
      .resolves.toBeNull();
  });

  it("consulta la lista de confirmaciones de un feriado", async () => {
    const consultarConfirmaciones = vi.fn().mockResolvedValue([confirmacionVista]);
    await expect(crearConsultarConfirmacionesFeriado({ consultarConfirmaciones })(rrhh, 3))
      .resolves.toEqual([confirmacionVista]);
    expect(consultarConfirmaciones).toHaveBeenCalledExactlyOnceWith(rrhh, 3);
  });

  it("una confirmación con tramos solapados se rechaza antes de persistir", async () => {
    const guardarConfirmacion = vi.fn();
    await expect(crearGuardarConfirmacionFeriado({ guardarConfirmacion })(rrhh, {
      empleadoId,
      calendarioId: 3,
      tramos: [{ desde: 480, hasta: 720 }, { desde: 600, hasta: 900 }],
      motivo: "Solapados",
    })).rejects.toMatchObject({ codigo: "FER-CONFIRMACION-TRAMO-SOLAPADO" });
    expect(guardarConfirmacion).not.toHaveBeenCalled();
  });
});

/** TK-68 · RN-LIQ-48: minutos atribuibles a cada fecha, sin doble conteo entre días. */
describe("TK-68 · RN-LIQ-48: atribución de minutos por fecha del feriado", () => {
  const conTramos = (cambios: Partial<ConfirmacionFeriadoVista>): ConfirmacionFeriadoVista => ({
    ...confirmacionVista,
    ...cambios,
  });

  it("un tramo 22:00–04:00 aporta solo los 120 minutos de su fecha ancla", () => {
    expect(minutosAtribuidosPorFecha([
      conTramos({ tramos: [{ desde: 1320, hasta: 240 }], minutosEfectivos: 360 }),
    ])).toEqual([{ empleadoId, fecha: "2026-12-25", minutos: 120 }]);
  });

  it("en feriados consecutivos solo los tramos de cada confirmación rigen su fecha", () => {
    expect(minutosAtribuidosPorFecha([
      conTramos({ tramos: [{ desde: 1320, hasta: 240 }], minutosEfectivos: 360 }),
      conTramos({
        confirmacionId: 12, calendarioId: 4, fecha: "2026-12-26", nombre: "Boxing Day",
        tramos: [{ desde: 0, hasta: 480 }], minutosEfectivos: 480,
      }),
    ])).toEqual([
      { empleadoId, fecha: "2026-12-25", minutos: 120 },
      { empleadoId, fecha: "2026-12-26", minutos: 480 },
    ]);
  });

  it("el resto no cuenta si el día siguiente se confirmó sin trabajo o trabajó otro empleado", () => {
    const ancla = conTramos({ tramos: [{ desde: 1320, hasta: 240 }], minutosEfectivos: 360 });
    expect(minutosAtribuidosPorFecha([
      ancla,
      conTramos({
        confirmacionId: 12, calendarioId: 4, fecha: "2026-12-26",
        tramos: [], minutosEfectivos: 0, estado: "CONFIRMADA_SIN_TRABAJO",
      }),
    ])).toEqual([{ empleadoId, fecha: "2026-12-25", minutos: 120 }]);
    expect(minutosAtribuidosPorFecha([
      ancla,
      conTramos({
        confirmacionId: 13, calendarioId: 4, fecha: "2026-12-26",
        empleadoId: idDe<"Empleado">(9), tramos: [{ desde: 480, hasta: 720 }], minutosEfectivos: 240,
      }),
    ])).toEqual([
      { empleadoId, fecha: "2026-12-25", minutos: 120 },
      { empleadoId: idDe<"Empleado">(9), fecha: "2026-12-26", minutos: 240 },
    ]);
  });

  it("los tramos sin cruce y las confirmaciones sin trabajo no mezclan fechas", () => {
    expect(minutosAtribuidosPorFecha([
      confirmacionVista,
      conTramos({
        confirmacionId: 12, calendarioId: 4, fecha: "2026-12-26",
        tramos: [], minutosEfectivos: 0, estado: "CONFIRMADA_SIN_TRABAJO",
      }),
    ])).toEqual([{ empleadoId, fecha: "2026-12-25", minutos: 240 }]);
    expect(minutosAtribuidosPorFecha([])).toEqual([]);
  });
});

/** TK-68 · RN-AUT-03: el permiso es solo de Administración y RRHH, también para el jefe con horas:cargar. */
describe("TK-68 · RN-AUT-03: permiso feriados:administrar", () => {
  it.each(["EMPLEADO", "JEFE_UNIDAD", "FINANZAS"] as const)(
    "el perfil %s no carga el calendario ni confirma tramos",
    async (perfil) => {
      const actor = unUsuario({ perfil });
      const guardarDia = vi.fn();
      const guardarConfirmacion = vi.fn();
      const consultarCalendario = vi.fn();
      await expect(crearGuardarDiaCalendario({ guardarDia })(actor, {
        fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL",
      })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
      await expect(crearGuardarConfirmacionFeriado({ guardarConfirmacion })(actor, {
        empleadoId, calendarioId: 3, tramos: [], motivo: "Intento",
      })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
      await expect(crearConsultarCalendario({ consultarCalendario })(actor, "2026-12-01", "2026-12-31"))
        .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
      expect(guardarDia).not.toHaveBeenCalled();
      expect(guardarConfirmacion).not.toHaveBeenCalled();
      expect(consultarCalendario).not.toHaveBeenCalled();
    },
  );
});
