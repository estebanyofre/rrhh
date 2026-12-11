import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearConfigurarHorario, type DatosHorarioNuevo } from "./ConfigurarHorario";

const empleadoId = idDe<"Empleado">(12);

const datos: DatosHorarioNuevo = {
  vigenteDesde: "2026-01-05",
  semanasCiclo: 2,
  reglasSemanales: [
    { diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 360, hasta: 840 }] },
    { diaSemana: 1, semanaCiclo: 2, tramos: [{ desde: 840, hasta: 1320 }] },
  ],
  reglasMensuales: [{ diaSemana: 6, ocurrencia: 2, tramos: [{ desde: 480, hasta: 780 }] }],
  excepciones: [{ fecha: "2026-01-06", sinJornada: true, tramos: [] }],
  motivo: "Rotativo de cuadrante",
};

describe("configurar horario del legajo", () => {
  it("UC-41: RRHH guarda una nueva vigencia de horario con sus reglas y excepciones", async () => {
    const guardados: DatosHorarioNuevo[] = [];
    const configurar = crearConfigurarHorario({
      async guardar(_actor, id, datosGuardados) {
        expect(id).toBe(empleadoId);
        guardados.push(datosGuardados);
      },
    });
    await expect(configurar(unUsuario({ perfil: "RRHH" }), empleadoId, datos)).resolves.toBeUndefined();
    expect(guardados).toEqual([datos]);
  });

  it("UC-41 · RN-AUT-03: sin permiso de escritura del legajo no accede a la configuración", async () => {
    const guardar = vi.fn();
    const configurar = crearConfigurarHorario({ guardar });
    await expect(configurar(unUsuario({ perfil: "EMPLEADO" }), empleadoId, datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(configurar(unUsuario({ perfil: "JEFE_UNIDAD" }), empleadoId, datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-41 · RN-HOR-02: rechaza un tramo inválido antes de persistir", async () => {
    const guardar = vi.fn();
    const configurar = crearConfigurarHorario({ guardar });
    await expect(configurar(unUsuario({ perfil: "RRHH" }), empleadoId, {
      ...datos,
      reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 540, hasta: 540 }] }],
    })).rejects.toMatchObject({ codigo: "HOR-TRAMO-INVALIDO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-41 · RN-HOR-01: rechaza una fecha de inicio inválida antes de persistir", async () => {
    const guardar = vi.fn();
    const configurar = crearConfigurarHorario({ guardar });
    await expect(configurar(unUsuario({ perfil: "RRHH" }), empleadoId, { ...datos, vigenteDesde: "5/1/2026" }))
      .rejects.toMatchObject({ codigo: "HOR-FECHA-INVALIDA" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-41 · RN-HOR-02: rechaza dos reglas del mismo día y semana del ciclo", async () => {
    const guardar = vi.fn();
    const configurar = crearConfigurarHorario({ guardar });
    await expect(configurar(unUsuario({ perfil: "RRHH" }), empleadoId, {
      ...datos,
      reglasSemanales: [
        { diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 360, hasta: 840 }] },
        { diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 840, hasta: 1320 }] },
      ],
    })).rejects.toMatchObject({ codigo: "HOR-REGLA-DUPLICADA" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-41 · RN-HOR-08: rechaza una excepción fuera de la vigencia que abre", async () => {
    const guardar = vi.fn();
    const configurar = crearConfigurarHorario({ guardar });
    await expect(configurar(unUsuario({ perfil: "RRHH" }), empleadoId, {
      ...datos,
      excepciones: [{ fecha: "2025-12-25", sinJornada: true, tramos: [] }],
    })).rejects.toMatchObject({ codigo: "HOR-EXCEPCION-INVALIDA" });
    expect(guardar).not.toHaveBeenCalled();
  });
});
