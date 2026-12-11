import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearCargarHorasAdicionales } from "./CargarHorasAdicionales";

const empleadoId = idDe<"Empleado">(7);
const carga = {
  empleadoId,
  fecha: "2026-12-15",
  modo: "MINUTOS" as const,
  minutos: 120,
  tramo: null,
  motivo: "Cobertura de ausencia",
};

describe("cargar horas adicionales", () => {
  it("UC-42 · RN-HOR-11: RRHH carga horas adicionales en minutos con motivo", async () => {
    const guardadas: unknown[] = [];
    const cargar = crearCargarHorasAdicionales({
      async guardar(actor, datos) {
        expect(actor).toBeDefined();
        guardadas.push(datos);
      },
    });
    await expect(cargar(unUsuario({ perfil: "RRHH" }), carga)).resolves.toBeUndefined();
    expect(guardadas).toEqual([carga]);
  });

  it("UC-42 · RN-HOR-11: un jefe carga para un legajo y la forma viaja con tramo", async () => {
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [2] });
    const guardar = vi.fn();
    const cargar = crearCargarHorasAdicionales({ guardar });
    await expect(cargar(jefe, {
      empleadoId, fecha: "2026-12-15", modo: "TRAMO", minutos: null,
      tramo: { desde: 1260, hasta: 300 }, motivo: "Turno extra nocturno",
    })).resolves.toBeUndefined();
    expect(guardar).toHaveBeenCalledWith(jefe, {
      empleadoId, fecha: "2026-12-15", modo: "TRAMO", minutos: null,
      tramo: { desde: 1260, hasta: 300 }, motivo: "Turno extra nocturno",
    });
  });

  it("UC-42 · RN-AUT-03: sin horas:cargar no se cargan horas adicionales", async () => {
    const guardar = vi.fn();
    const cargar = crearCargarHorasAdicionales({ guardar });
    await expect(cargar(unUsuario({ perfil: "EMPLEADO" }), carga))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-42 · RN-HOR-11: una carga inválida no llega a persistir", async () => {
    const guardar = vi.fn();
    const cargar = crearCargarHorasAdicionales({ guardar });
    await expect(cargar(unUsuario({ perfil: "RRHH" }), { ...carga, minutos: 0 }))
      .rejects.toMatchObject({ codigo: "HOR-MINUTOS-INVALIDOS" });
    await expect(cargar(unUsuario({ perfil: "RRHH" }), { ...carga, motivo: "  " }))
      .rejects.toMatchObject({ codigo: "HOR-MOTIVO-REQUERIDO" });
    expect(guardar).not.toHaveBeenCalled();
  });
});
