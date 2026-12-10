import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearPrevisualizarJornadas, crearPrevisualizarDefinicion, type DatosHorarioLegajo } from "./PrevisualizarJornadas";

const empleadoId = idDe<"Empleado">(12);

/** Lunes a viernes de 09:00 a 17:00 con pausa de mediodía. */
const datosLegajo: DatosHorarioLegajo = {
  fechaIngreso: "2020-01-01",
  fechaEgreso: null,
  horarios: [{
    vigenteDesde: "2026-01-05",
    vigenteHasta: null,
    semanasCiclo: 1,
    reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
      diaSemana,
      semanaCiclo: 1,
      tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
    })),
    reglasMensuales: [],
    excepciones: [],
  }],
};

describe("previsualizar jornadas programadas", () => {
  it("UC-41: calcula los minutos programados por fecha para el rango pedido", async () => {
    const caso = crearPrevisualizarJornadas({
      datosParaCalcular: vi.fn().mockResolvedValue(datosLegajo),
    });
    const jornadas = await caso(unUsuario({ perfil: "RRHH" }), empleadoId, "2026-01-05", "2026-01-11");
    expect(jornadas?.length).toBe(7);
    expect(jornadas?.[0]).toMatchObject({ fecha: "2026-01-05", minutos: 420, fuente: "SEMANAL" });
    expect(jornadas?.[5]).toMatchObject({ fecha: "2026-01-10", minutos: 0, fuente: null });
    expect(jornadas?.[6]).toMatchObject({ fecha: "2026-01-11", minutos: 0, fuente: null });
  });

  it("UC-41 · RN-HOR-09: un legajo sin horario previsualiza todas las fechas sin jornada", async () => {
    const caso = crearPrevisualizarJornadas({
      datosParaCalcular: vi.fn().mockResolvedValue({ ...datosLegajo, horarios: [] }),
    });
    const jornadas = await caso(unUsuario({ perfil: "RRHH" }), empleadoId, "2026-01-05", "2026-01-06");
    expect(jornadas?.map((j) => j.minutos)).toEqual([0, 0]);
  });

  it("UC-41 · RN-AUT-03: sin permiso de lectura no previsualiza", async () => {
    const datosParaCalcular = vi.fn();
    const caso = crearPrevisualizarJornadas({ datosParaCalcular });
    await expect(caso(unUsuario({ perfil: "EMPLEADO", permisos: ["miperfil:editar"] }), empleadoId, "2026-01-05", "2026-01-06"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(datosParaCalcular).not.toHaveBeenCalled();
  });

  it("UC-41: un empleado fuera de alcance no expone datos y devuelve nulo", async () => {
    const caso = crearPrevisualizarJornadas({ datosParaCalcular: vi.fn().mockResolvedValue(null) });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId, "2026-01-05", "2026-01-06")).resolves.toBeNull();
  });

  it("UC-41: previsualiza una definición sin guardar junto a las vigencias existentes", async () => {
    const caso = crearPrevisualizarDefinicion({
      datosParaCalcular: vi.fn().mockResolvedValue(datosLegajo),
    });
    const definicion = {
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 360, hasta: 840 }] }], // lunes 06:00-14:00
      reglasMensuales: [],
      excepciones: [],
    };
    const jornadas = await caso(unUsuario({ perfil: "RRHH" }), empleadoId, definicion, "2026-01-05", "2026-01-05");
    // La definición del formulario reemplaza al horario guardado para la fecha que cubre.
    expect(jornadas?.[0]).toMatchObject({ fecha: "2026-01-05", minutos: 480, fuente: "SEMANAL" });
  });

  it("UC-41: sin datos del legajo la previsualización de la definición devuelve nulo", async () => {
    const caso = crearPrevisualizarDefinicion({ datosParaCalcular: vi.fn().mockResolvedValue(null) });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId,
      { vigenteDesde: "2026-01-05", vigenteHasta: null, semanasCiclo: 1, reglasSemanales: [], reglasMensuales: [], excepciones: [] },
      "2026-01-05", "2026-01-06")).resolves.toBeNull();
  });

  it("UC-41 · RN-AUT-03: sin permiso no previsualiza definiciones", async () => {
    const datosParaCalcular = vi.fn();
    const caso = crearPrevisualizarDefinicion({ datosParaCalcular });
    await expect(caso(unUsuario({ perfil: "EMPLEADO", permisos: ["miperfil:editar"] }), empleadoId,
      { vigenteDesde: "2026-01-05", vigenteHasta: null, semanasCiclo: 1, reglasSemanales: [], reglasMensuales: [], excepciones: [] },
      "2026-01-05", "2026-01-06")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(datosParaCalcular).not.toHaveBeenCalled();
  });

  it.each(["05/01/2026", ""])("UC-41: rechaza el rango con fecha inválida %s", async (desde) => {
    const datosParaCalcular = vi.fn();
    const caso = crearPrevisualizarJornadas({ datosParaCalcular });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId, desde, "2026-01-06"))
      .rejects.toMatchObject({ codigo: "HOR-FECHA-INVALIDA" });
    expect(datosParaCalcular).not.toHaveBeenCalled();
  });

  it("UC-41: rechaza un rango que termina antes de empezar", async () => {
    const datosParaCalcular = vi.fn();
    const caso = crearPrevisualizarJornadas({ datosParaCalcular });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId, "2026-01-06", "2026-01-05"))
      .rejects.toMatchObject({ codigo: "HOR-FECHA-INVALIDA" });
    expect(datosParaCalcular).not.toHaveBeenCalled();
  });
});
