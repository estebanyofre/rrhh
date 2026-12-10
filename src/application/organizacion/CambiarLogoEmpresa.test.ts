import { describe, expect, it } from "vitest";
import type { Repositorios } from "@/application/shared/UnitOfWork";
import { MemoriaOrganizacionRepository } from "@/infrastructure/persistence/memoria/MemoriaOrganizacionRepository";
import { UnidadDeTrabajoMemoria } from "@/infrastructure/persistence/memoria/UnidadDeTrabajoMemoria";
import { unaEmpresa } from "@/testing/empresa";
import { unUsuario } from "@/testing/usuario";
import { crearCambiarLogoEmpresa } from "./CambiarLogoEmpresa";

function archivo(tipo: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], "logo.png", { type: tipo });
}

function preparar(logoInicial: string | null = null) {
  const memoria = new MemoriaOrganizacionRepository([], unaEmpresa({ logoPath: logoInicial }));
  const uow = new UnidadDeTrabajoMemoria({ organizacion: memoria });
  const subidas: string[] = [];
  const borrados: string[] = [];
  const archivos = {
    subir: async (empresa: number) => {
      const ruta = `${empresa}/logo-${subidas.length + 1}`;
      subidas.push(ruta);
      return ruta;
    },
    borrar: async (ruta: string) => {
      borrados.push(ruta);
    },
  };
  return {
    cambiar: crearCambiarLogoEmpresa(uow, archivos),
    empresaActual: () => memoria.obtenerEmpresa(),
    subidas, borrados,
  };
}

describe("cambiar el logo de la empresa", () => {
  it("UC-40: sube el archivo, fija la ruta nueva y borra la anterior", async () => {
    const { cambiar, empresaActual, subidas, borrados } = preparar("1/viejo");

    await cambiar(unUsuario({ perfil: "ADMIN" }), archivo("image/png", 100));

    await expect(empresaActual()).resolves.toMatchObject({ logoPath: subidas[0] });
    expect(borrados).toEqual(["1/viejo"]);
  });

  it("UC-40: borra el archivo subido si falla el guardado de la ruta", async () => {
    const uow = new UnidadDeTrabajoMemoria({
      organizacion: {
        async obtenerEmpresa() { return unaEmpresa(); },
        async fijarLogo() { return false; },
      },
    } as unknown as Repositorios);
    const borrados: string[] = [];
    const cambiar = crearCambiarLogoEmpresa(uow, {
      subir: async (empresa: number) => `${empresa}/huerfano`,
      borrar: async (ruta: string) => {
        borrados.push(ruta);
      },
    });

    await expect(cambiar(unUsuario({ perfil: "ADMIN" }), archivo("image/png", 100)))
      .rejects.toMatchObject({ codigo: "ORG-EMPRESA-NO-CONFIGURADA" });

    expect(borrados).toEqual(["1/huerfano"]);
  });

  it("UC-40: rechaza un archivo que no es png, jpeg o webp", async () => {
    const { cambiar, empresaActual } = preparar();

    for (const tipo of ["image/gif", "application/pdf", ""]) {
      await expect(cambiar(unUsuario({ perfil: "ADMIN" }), archivo(tipo, 100)))
        .rejects.toMatchObject({ codigo: "ORG-EMPRESA-LOGO-INVALIDO" });
    }

    await expect(empresaActual()).resolves.toMatchObject({ logoPath: null });
  });

  it("UC-40: rechaza un archivo vacío o de más de 2 MB", async () => {
    const { cambiar } = preparar();

    await expect(cambiar(unUsuario({ perfil: "ADMIN" }), archivo("image/png", 0)))
      .rejects.toMatchObject({ codigo: "ORG-EMPRESA-LOGO-INVALIDO" });
    await expect(cambiar(unUsuario({ perfil: "ADMIN" }), archivo("image/png", 2 * 1024 * 1024 + 1)))
      .rejects.toMatchObject({ codigo: "ORG-EMPRESA-LOGO-INVALIDO" });
  });

  it("RN-AUT-03: rechaza a quien no administra la organización", async () => {
    const { cambiar } = preparar();

    await expect(cambiar(unUsuario({ perfil: "RRHH" }), archivo("image/png", 100)))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});
