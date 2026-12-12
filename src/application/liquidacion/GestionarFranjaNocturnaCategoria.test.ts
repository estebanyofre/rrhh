import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearConfigurarFranjaNocturnaCategoria,
  crearConsultarFranjaNocturnaCategoria,
  type ConfiguracionFranjaNocturnaCategoria,
} from "./GestionarFranjaNocturnaCategoria";

const rrhh = unUsuario({ perfil: "RRHH" });
const datos: ConfiguracionFranjaNocturnaCategoria = {
  categoriaId: idDe<"Categoria">(3),
  desdeMinutos: 1260,
  hastaMinutos: 360,
  vigenteDesde: "2027-01-01",
  motivo: "  Franja inicial  ",
};

/** TK-68 · UC-77 · RN-LIQ-49: configurar la franja nocturna por categoría con el permiso de categorías. */
describe("TK-68 · configurar franja nocturna por categoría", () => {
  it("RRHH guarda la configuración validada y el motivo recortado", async () => {
    const guardar = vi.fn();
    const caso = crearConfigurarFranjaNocturnaCategoria({ guardar });
    await caso(rrhh, datos);
    expect(guardar).toHaveBeenCalledExactlyOnceWith(rrhh, { ...datos, motivo: "Franja inicial" });
  });

  it("TK-68 · UC-77 · RN-AUT-03: sin categorias:administrar no configura ni consulta", async () => {
    const guardar = vi.fn();
    const consultar = vi.fn();
    const empleado = unUsuario({ perfil: "EMPLEADO" });
    await expect(crearConfigurarFranjaNocturnaCategoria({ guardar })(empleado, datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(crearConsultarFranjaNocturnaCategoria({ consultarHistorial: consultar })(empleado, datos.categoriaId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
    expect(consultar).not.toHaveBeenCalled();
  });

  it("TK-68 · RN-LIQ-49: una franja reducida se rechaza antes de persistir", async () => {
    const guardar = vi.fn();
    const caso = crearConfigurarFranjaNocturnaCategoria({ guardar });
    await expect(caso(rrhh, { ...datos, desdeMinutos: 1320 }))
      .rejects.toMatchObject({ codigo: "LIQ-FRANJA-NOCTURNA-REDUCIDA" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("TK-68 · UC-77: consulta el historial de la categoría con su vigencia", async () => {
    const historial = [{
      id: 9, categoriaId: datos.categoriaId, desdeMinutos: 1200, hastaMinutos: 420,
      vigenteDesde: "2027-03-01", vigenteHasta: null, motivo: "Extensión por CCT", activo: true,
    }];
    const consultar = vi.fn().mockResolvedValue(historial);
    const caso = crearConsultarFranjaNocturnaCategoria({ consultarHistorial: consultar });
    await expect(caso(rrhh, datos.categoriaId)).resolves.toEqual(historial);
    expect(consultar).toHaveBeenCalledExactlyOnceWith(rrhh, datos.categoriaId);
  });
});
