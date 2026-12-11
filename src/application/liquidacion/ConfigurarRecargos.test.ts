import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarRecargos, crearGuardarRecargo } from "./ConfigurarRecargos";

const empresaId = idDe<"Empresa">(1);
const rrhh = unUsuario({ perfil: "RRHH" });
const finanzas = unUsuario({ perfil: "FINANZAS" });

const recargo = { empresaId, tipo: "HABIL" as const, milesimas: 50000, vigenteDesde: "2026-12-01", motivo: "Revisión del contador" };

describe("configurar recargos de horas", () => {
  it("UC-43 · RN-LIQ-26: Finanzas guarda un recargo con vigencia", async () => {
    const guardados: unknown[] = [];
    const guardar = crearGuardarRecargo({ async guardar(actor, datos) { guardados.push(datos); } });
    await expect(guardar(finanzas, recargo)).resolves.toBeUndefined();
    expect(guardados).toEqual([{ ...recargo, motivo: "Revisión del contador" }]);
  });

  it("UC-43: RRHH (conceptos:administrar) también puede guardar", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarRecargo({ guardar });
    await expect(caso(rrhh, recargo)).resolves.toBeUndefined();
    expect(guardar).toHaveBeenCalled();
  });

  it("UC-43 · RN-AUT-03: un jefe sin conceptos:administrar no configura recargos", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarRecargo({ guardar });
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD" }), recargo))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it.each([0.5, -1, 100001, Number.NaN])("UC-43 · RN-LIQ-26: rechaza la tasa inválida %s antes de persistir", async (milesimas) => {
    const guardar = vi.fn();
    const caso = crearGuardarRecargo({ guardar });
    await expect(caso(rrhh, { ...recargo, milesimas })).rejects.toMatchObject({ codigo: "LIQ-RECARGO-INVALIDO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-43 · RN-LIQ-26: rechaza una vigencia inválida antes de persistir", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarRecargo({ guardar });
    await expect(caso(rrhh, { ...recargo, vigenteDesde: "01/12/2026" }))
      .rejects.toMatchObject({ codigo: "HOR-FECHA-INVALIDA" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-43: consulta los recargos vigentes con horas:cargar o conceptos:administrar", async () => {
    const vigentes = [{ tipo: "HABIL", milesimas: 50000, vigenteDesde: "2026-12-01" }];
    const consultar = vi.fn().mockResolvedValue(vigentes);
    const caso = crearConsultarRecargos({ consultar });
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] }), empresaId)).resolves.toEqual(vigentes);
  });

  it("UC-43 · RN-AUT-03: sin ninguno de los dos permisos no consulta", async () => {
    const consultar = vi.fn();
    const caso = crearConsultarRecargos({ consultar });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), empresaId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(consultar).not.toHaveBeenCalled();
  });
});
