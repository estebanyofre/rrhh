import { describe, expect, it } from "vitest";
import { MemoriaOrganizacionRepository } from "@/infrastructure/persistence/memoria/MemoriaOrganizacionRepository";
import { UnidadDeTrabajoMemoria } from "@/infrastructure/persistence/memoria/UnidadDeTrabajoMemoria";
import { unaEmpresa } from "@/testing/empresa";
import { unUsuario } from "@/testing/usuario";
import { DomainError } from "@/domain/shared/DomainError";
import { crearRegistrarEmpresa } from "./RegistrarEmpresa";

const datos = {
  nombre: "Mi empresa S.A.",
  razonSocial: "Mi empresa Sociedad Anónima",
  cuit: "30712345678",
  nombreFantasia: "Mi empresa",
};

function preparar(conEmpresa = false) {
  const memoria = new MemoriaOrganizacionRepository([], conEmpresa ? unaEmpresa() : null);
  const uow = new UnidadDeTrabajoMemoria({ organizacion: memoria });
  return { registrar: crearRegistrarEmpresa(uow), empresaActual: () => memoria.obtenerEmpresa() };
}

describe("registrar la primera empresa", () => {
  it("UC-40: da de alta la empresa con sus datos comerciales", async () => {
    const { registrar, empresaActual } = preparar();

    await registrar(unUsuario({ perfil: "ADMIN" }), datos);

    await expect(empresaActual()).resolves.toMatchObject({ ...datos, logoPath: null });
  });

  it("UC-40: rechaza con ORG-EMPRESA-YA-CONFIGURADA si ya hay una", async () => {
    const { registrar, empresaActual } = preparar(true);

    await expect(registrar(unUsuario({ perfil: "ADMIN" }), datos)).rejects.toMatchObject({
      codigo: "ORG-EMPRESA-YA-CONFIGURADA",
    });

    await expect(empresaActual()).resolves.toEqual(unaEmpresa());
  });

  it("RN-ORG-06: rechaza un nombre vacío", async () => {
    const { registrar, empresaActual } = preparar();

    await expect(
      registrar(unUsuario({ perfil: "ADMIN" }), { ...datos, nombre: " " }),
    ).rejects.toMatchObject({ codigo: "ORG-EMPRESA-NOMBRE-VACIO" });

    await expect(empresaActual()).resolves.toBeNull();
  });

  it("RN-ORG-07: rechaza un CUIT que no tiene once dígitos", async () => {
    const { registrar } = preparar();

    await expect(
      registrar(unUsuario({ perfil: "ADMIN" }), { ...datos, cuit: "30-71234567-8" }),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("RN-AUT-03: rechaza a quien no administra la organización", async () => {
    const { registrar, empresaActual } = preparar();

    await expect(registrar(unUsuario({ perfil: "EMPLEADO" }), datos)).rejects.toMatchObject({
      codigo: "AUT-SIN-PERMISO",
    });

    await expect(empresaActual()).resolves.toBeNull();
  });
});
