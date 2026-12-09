import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearEditarCategoria, type DatosEdicionCategoria } from "./EditarCategoria";

const datos: DatosEdicionCategoria = {
  categoriaId: idDe<"Categoria">(7),
  nombre: "Técnico senior",
  importeCentavos: 420_035,
  vigenteDesde: "2028-02-01",
};

describe("editar categoría", () => {
  it("UC-10: RRHH corrige el nombre, el importe y la fecha desde del precio vigente", async () => {
    const editadas: DatosEdicionCategoria[] = [];
    const editar = crearEditarCategoria({
      async editar(_actor, cambios) {
        editadas.push(cambios);
      },
    });
    await expect(editar(unUsuario({ perfil: "RRHH" }), datos)).resolves.toBeUndefined();
    expect(editadas).toEqual([datos]);
  });

  it("UC-10: sin importe ni fecha solo se corrige el nombre", async () => {
    const editarRegistro = vi.fn();
    const editar = crearEditarCategoria({ editar: editarRegistro });
    await editar(unUsuario({ perfil: "RRHH" }), { categoriaId: datos.categoriaId, nombre: "Técnico senior" });
    expect(editarRegistro).toHaveBeenCalledWith(expect.anything(), {
      categoriaId: 7,
      nombre: "Técnico senior",
    });
  });

  it("RN-CAT-10: rechaza un nombre vacío antes de persistir", async () => {
    const editarRegistro = vi.fn();
    const editar = crearEditarCategoria({ editar: editarRegistro });
    await expect(editar(unUsuario({ perfil: "RRHH" }), { ...datos, nombre: "  " }))
      .rejects.toMatchObject({ codigo: "CAT-NOMBRE-VACIO" });
    expect(editarRegistro).not.toHaveBeenCalled();
  });

  it.each([0, -1])("RN-CAT-06: rechaza el importe corregido %i antes de persistir", async (importeCentavos) => {
    const editarRegistro = vi.fn();
    const editar = crearEditarCategoria({ editar: editarRegistro });
    await expect(editar(unUsuario({ perfil: "RRHH" }), { ...datos, importeCentavos }))
      .rejects.toMatchObject({ codigo: "CAT-IMPORTE-INVALIDO" });
    expect(editarRegistro).not.toHaveBeenCalled();
  });

  it("RN-CAT-03: rechaza una fecha desde que no es el primer día del mes", async () => {
    const editarRegistro = vi.fn();
    const editar = crearEditarCategoria({ editar: editarRegistro });
    await expect(editar(unUsuario({ perfil: "RRHH" }), { ...datos, vigenteDesde: "2028-02-02" }))
      .rejects.toMatchObject({ codigo: "CAT-FECHA-NO-PRIMER-DIA" });
    expect(editarRegistro).not.toHaveBeenCalled();
  });

  it("UC-10 · RN-AUT-03: sin permiso no accede a la edición de categorías", async () => {
    const editarRegistro = vi.fn();
    const editar = crearEditarCategoria({ editar: editarRegistro });
    await expect(editar(unUsuario({ perfil: "EMPLEADO" }), datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(editarRegistro).not.toHaveBeenCalled();
  });
});
