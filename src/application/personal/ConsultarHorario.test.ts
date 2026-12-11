import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarHorario, type HorarioLegajoVista } from "./ConsultarHorario";

const empleadoId = idDe<"Empleado">(12);

const vista: HorarioLegajoVista = {
  empleadoId,
  legajo: "00012",
  nombreCompleto: "Ana Pérez",
  vigencias: [{
    id: 3,
    vigenteDesde: "2026-01-05",
    vigenteHasta: null,
    semanasCiclo: 1,
    reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 540, hasta: 1020 }] }],
    reglasMensuales: [],
    excepciones: [],
  }],
};

describe("consultar el horario del legajo", () => {
  it("UC-41 · RN-HOR-09: devuelve las vigencias del legajo para quien puede leerlo", async () => {
    const consultar = vi.fn().mockResolvedValue(vista);
    const caso = crearConsultarHorario({ consultar });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId)).resolves.toEqual(vista);
    expect(consultar).toHaveBeenCalledWith(expect.anything(), empleadoId);
  });

  it("UC-41 · RN-HOR-09: un legajo sin horario devuelve la vista sin vigencias", async () => {
    const sinHorario: HorarioLegajoVista = { ...vista, vigencias: [] };
    const caso = crearConsultarHorario({ consultar: vi.fn().mockResolvedValue(sinHorario) });
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD" }), empleadoId)).resolves.toMatchObject({ vigencias: [] });
  });

  it("UC-41 · RN-AUT-03: sin permiso de lectura del legajo no consulta el horario", async () => {
    const consultar = vi.fn();
    const caso = crearConsultarHorario({ consultar });
    await expect(caso(unUsuario({ perfil: "FINANZAS", permisos: [] }), empleadoId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(consultar).not.toHaveBeenCalled();
  });
});
