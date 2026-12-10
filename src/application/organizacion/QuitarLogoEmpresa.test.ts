import { describe, expect, it } from "vitest";
import { MemoriaOrganizacionRepository } from "@/infrastructure/persistence/memoria/MemoriaOrganizacionRepository";
import { UnidadDeTrabajoMemoria } from "@/infrastructure/persistence/memoria/UnidadDeTrabajoMemoria";
import { unaEmpresa } from "@/testing/empresa";
import { unUsuario } from "@/testing/usuario";
import { crearQuitarLogoEmpresa } from "./QuitarLogoEmpresa";

function preparar(logoInicial: string | null) {
  const memoria = new MemoriaOrganizacionRepository([], unaEmpresa({ logoPath: logoInicial }));
  const uow = new UnidadDeTrabajoMemoria({ organizacion: memoria });
  const borrados: string[] = [];
  const archivos = {
    borrar: async (ruta: string) => {
      borrados.push(ruta);
    },
  };
  return { quitar: crearQuitarLogoEmpresa(uow, archivos), empresaActual: () => memoria.obtenerEmpresa(), borrados };
}

describe("quitar el logo de la empresa", () => {
  it("UC-40: limpia la ruta y borra el archivo almacenado", async () => {
    const { quitar, empresaActual, borrados } = preparar("1/logo-1");

    await quitar(unUsuario({ perfil: "ADMIN" }));

    await expect(empresaActual()).resolves.toMatchObject({ logoPath: null });
    expect(borrados).toEqual(["1/logo-1"]);
  });

  it("UC-40: no hace nada si no había logo", async () => {
    const { quitar, empresaActual, borrados } = preparar(null);

    await expect(quitar(unUsuario({ perfil: "ADMIN" }))).resolves.toBeUndefined();

    await expect(empresaActual()).resolves.toMatchObject({ logoPath: null });
    expect(borrados).toEqual([]);
  });

  it("RN-AUT-03: rechaza a quien no administra la organización", async () => {
    const { quitar } = preparar("1/logo-1");

    await expect(quitar(unUsuario({ perfil: "EMPLEADO" }))).rejects.toMatchObject({
      codigo: "AUT-SIN-PERMISO",
    });
  });
});
