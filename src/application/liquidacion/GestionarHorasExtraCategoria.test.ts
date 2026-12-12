import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearConfigurarHorasExtraCategoria,
  crearConsultarHorasExtraCategoria,
  type ConfiguracionHorasExtraCategoria,
} from "./GestionarHorasExtraCategoria";

const rrhh = unUsuario({ perfil: "RRHH" });
const datos: ConfiguracionHorasExtraCategoria = {
  categoriaId: idDe<"Categoria">(3),
  modalidadCategoria: "MENSUAL",
  alcance: "DIARIO",
  umbralMinutos: 480,
  divisorHoras: 240,
  vigenteDesde: "2027-01-01",
  motivo: "  Criterio inicial  ",
};

/** TK-67: configurar las horas extra por categoría con el permiso de categorías. */
describe("TK-67 · configurar horas extra por categoría", () => {
  it("RRHH guarda la configuración validada y el motivo recortado", async () => {
    const guardar = vi.fn();
    const caso = crearConfigurarHorasExtraCategoria({ guardar });
    await caso(rrhh, datos);
    expect(guardar).toHaveBeenCalledExactlyOnceWith(rrhh, { ...datos, motivo: "Criterio inicial" });
  });

  it("TK-67 · RN-AUT-03: sin categorias:administrar no configura ni consulta", async () => {
    const guardar = vi.fn();
    const consultar = vi.fn();
    const empleado = unUsuario({ perfil: "EMPLEADO" });
    await expect(crearConfigurarHorasExtraCategoria({ guardar })(empleado, datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(crearConsultarHorasExtraCategoria({ consultarHistorial: consultar })(empleado, datos.categoriaId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
    expect(consultar).not.toHaveBeenCalled();
  });

  it("TK-67: una configuración inválida se rechaza antes de persistir", async () => {
    const guardar = vi.fn();
    const caso = crearConfigurarHorasExtraCategoria({ guardar });
    await expect(caso(rrhh, { ...datos, umbralMinutos: 1441 }))
      .rejects.toMatchObject({ codigo: "LIQ-HORAS-EXTRA-VALOR-INVALIDO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("TK-67: consulta el historial de la categoría con su vigencia", async () => {
    const historial = [{
      id: 9, categoriaId: datos.categoriaId, modalidadCategoria: "MENSUAL" as const,
      alcance: "DIARIO" as const, umbralMinutos: 480, divisorHoras: 240,
      vigenteDesde: "2027-01-01", vigenteHasta: null, motivo: "Criterio inicial", activo: true,
    }];
    const consultar = vi.fn().mockResolvedValue(historial);
    const caso = crearConsultarHorasExtraCategoria({ consultarHistorial: consultar });
    await expect(caso(rrhh, datos.categoriaId)).resolves.toEqual(historial);
    expect(consultar).toHaveBeenCalledExactlyOnceWith(rrhh, datos.categoriaId);
  });
});
