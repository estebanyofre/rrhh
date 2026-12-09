import { describe, expect, it, vi } from "vitest";
import { empresaId, idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearAltaCategoria, type AltaCategoria } from "./CrearCategoria";

const datos: AltaCategoria = {
  empresaId: empresaId(1),
  codigo: "TEC",
  nombre: "Técnico",
  modalidad: "HORARIA",
  importeCentavos: 350_000,
  vigenteDesde: "2027-01-01",
};

describe("alta de categoría", () => {
  it("UC-10: registra la categoría y su primer precio en una sola operación", async () => {
    const registradas: AltaCategoria[] = [];
    const id = idDe<"Categoria">(1);
    const alta = crearAltaCategoria({
      async registrarConPrimerPrecio(_actor, categoria) {
        registradas.push(categoria);
        return id;
      },
    });
    await expect(alta(unUsuario({ perfil: "RRHH" }), datos)).resolves.toBe(id);
    expect(registradas).toEqual([{
      empresaId: 1, codigo: "TEC", nombre: "Técnico", modalidad: "HORARIA",
      importeCentavos: 350_000, vigenteDesde: "2027-01-01",
    }]);
  });

  it.each([0, -1])("RN-CAT-06: rechaza el importe inicial %i antes de persistir", async (importeCentavos) => {
    const registrarConPrimerPrecio = vi.fn();
    const alta = crearAltaCategoria({ registrarConPrimerPrecio });
    await expect(alta(unUsuario({ perfil: "RRHH" }), { ...datos, importeCentavos }))
      .rejects.toMatchObject({ codigo: "CAT-IMPORTE-INVALIDO" });
    expect(registrarConPrimerPrecio).not.toHaveBeenCalled();
  });

  it("UC-10 · RN-AUT-03: sin permiso no accede al registro de categorías", async () => {
    const registrarConPrimerPrecio = vi.fn();
    const alta = crearAltaCategoria({ registrarConPrimerPrecio });
    await expect(alta(unUsuario({ perfil: "EMPLEADO" }), datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registrarConPrimerPrecio).not.toHaveBeenCalled();
  });
});
