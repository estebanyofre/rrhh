import { describe, expect, it } from "vitest";
import type { Empresa } from "@/domain/organizacion/Empresa";
import { MemoriaOrganizacionRepository } from "@/infrastructure/persistence/memoria/MemoriaOrganizacionRepository";
import { UnidadDeTrabajoMemoria } from "@/infrastructure/persistence/memoria/UnidadDeTrabajoMemoria";
import { unaEmpresa } from "@/testing/empresa";
import { unUsuario } from "@/testing/usuario";
import { crearEditarEmpresa } from "./EditarEmpresa";

const datos = {
  nombre: "Editorial Sur S.A.",
  razonSocial: "Editorial Sur Sociedad Anónima",
  cuit: "30987654321",
  nombreFantasia: "Editorial Sur",
};

function preparar(empresa: Empresa | null = unaEmpresa()) {
  const memoria = new MemoriaOrganizacionRepository([], empresa);
  const uow = new UnidadDeTrabajoMemoria({ organizacion: memoria });
  return { editar: crearEditarEmpresa(uow), memoria, empresaActual: () => memoria.obtenerEmpresa() };
}

describe("editar los datos de la empresa", () => {
  it("UC-40: guarda nombre, razón social, CUIT y nombre de fantasía", async () => {
    const { editar, empresaActual } = preparar();

    await editar(unUsuario({ perfil: "ADMIN" }), datos);

    await expect(empresaActual()).resolves.toMatchObject(datos);
  });

  it("UC-40: vacía los opcionales cuando llegan sin texto", async () => {
    const { editar, empresaActual } = preparar();

    await editar(unUsuario({ perfil: "ADMIN" }), {
      nombre: "Solo el nombre",
      razonSocial: "  ",
      cuit: "",
      nombreFantasia: "",
    });

    await expect(empresaActual()).resolves.toMatchObject({
      nombre: "Solo el nombre",
      razonSocial: null,
      cuit: null,
      nombreFantasia: null,
    });
  });

  it("RN-ORG-06: rechaza un nombre vacío con ORG-EMPRESA-NOMBRE-VACIO", async () => {
    const { editar, empresaActual } = preparar();

    await expect(
      editar(unUsuario({ perfil: "ADMIN" }), { ...datos, nombre: "   " }),
    ).rejects.toMatchObject({ codigo: "ORG-EMPRESA-NOMBRE-VACIO" });

    await expect(empresaActual()).resolves.toMatchObject({ nombre: unaEmpresa().nombre });
  });

  it("RN-ORG-07: rechaza un CUIT que no tiene once dígitos", async () => {
    const { editar } = preparar();

    for (const cuit of ["1234", "3071234567a", "301234567890"]) {
      await expect(
        editar(unUsuario({ perfil: "ADMIN" }), { ...datos, cuit }),
      ).rejects.toMatchObject({ codigo: "ORG-EMPRESA-CUIT-INVALIDO" });
    }
  });

  it("RN-AUT-03: rechaza a quien no administra la organización", async () => {
    const { editar, empresaActual } = preparar();

    await expect(editar(unUsuario({ perfil: "RRHH" }), datos)).rejects.toMatchObject({
      codigo: "AUT-SIN-PERMISO",
    });

    await expect(empresaActual()).resolves.toEqual(unaEmpresa());
  });

  it("falla con ORG-EMPRESA-NO-CONFIGURADA cuando no hay una empresa", async () => {
    const { editar } = preparar(null);

    await expect(editar(unUsuario({ perfil: "ADMIN" }), datos)).rejects.toMatchObject({
      codigo: "ORG-EMPRESA-NO-CONFIGURADA",
    });
  });
});
