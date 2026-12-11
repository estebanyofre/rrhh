import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarHorasAdicionales, type HorasAdicionalesVista } from "./ConsultarHorasAdicionales";

const empleadoId = idDe<"Empleado">(7);

const vista: HorasAdicionalesVista = {
  empleadoId,
  legajo: "00007",
  nombreCompleto: "Ana Paz",
  cargas: [{
    id: 3,
    fecha: "2026-12-15",
    modo: "TRAMO",
    minutos: null,
    tramo: { desde: 1260, hasta: 300 },
    motivo: "Turno extra nocturno",
  }],
};

describe("consultar horas adicionales", () => {
  it("UC-42: devuelve el listado del empleado para quien puede cargar horas", async () => {
    const consultar = vi.fn().mockResolvedValue(vista);
    const caso = crearConsultarHorasAdicionales({ consultar });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId)).resolves.toEqual(vista);
    expect(consultar).toHaveBeenCalledWith(expect.anything(), empleadoId);
  });

  it("UC-42: un legajo sin cargas devuelve la vista vacía", async () => {
    const caso = crearConsultarHorasAdicionales({
      consultar: vi.fn().mockResolvedValue({ ...vista, cargas: [] }),
    });
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [2] }), empleadoId))
      .resolves.toMatchObject({ cargas: [] });
  });

  it("UC-42 · RN-AUT-03: sin horas:cargar no consulta", async () => {
    const consultar = vi.fn();
    const caso = crearConsultarHorasAdicionales({ consultar });
    await expect(caso(unUsuario({ perfil: "FINANZAS", permisos: [] }), empleadoId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(consultar).not.toHaveBeenCalled();
  });
});
