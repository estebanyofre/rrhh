import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import type { Empresa } from "@/domain/organizacion/Empresa";
import { MemoriaOrganizacionRepository } from "@/infrastructure/persistence/memoria/MemoriaOrganizacionRepository";
import { UnidadDeTrabajoMemoria } from "@/infrastructure/persistence/memoria/UnidadDeTrabajoMemoria";
import { unaEmpresa } from "@/testing/empresa";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarEmpresa } from "./ConsultarEmpresa";

function preparar(empresa: Empresa | null = unaEmpresa()) {
  const memoria = new MemoriaOrganizacionRepository([], empresa);
  const uow = new UnidadDeTrabajoMemoria({ organizacion: memoria });
  return { consultar: crearConsultarEmpresa(uow), memoria, uow };
}

describe("consultar la empresa única", () => {
  it("UC-40: devuelve la empresa con sus datos comerciales", async () => {
    const { consultar } = preparar();

    await expect(consultar(unUsuario({ perfil: "ADMIN" }))).resolves.toEqual(unaEmpresa());
  });

  it("UC-40: devuelve null cuando todavía no hay empresa configurada", async () => {
    const { consultar } = preparar(null);

    await expect(consultar(unUsuario({ perfil: "ADMIN" }))).resolves.toBeNull();
  });

  it("RN-AUT-03: rechaza con AUT-SIN-PERMISO a quien no administra la organización", async () => {
    const { consultar } = preparar();

    await expect(consultar(unUsuario({ perfil: "EMPLEADO" }))).rejects.toMatchObject({
      codigo: "AUT-SIN-PERMISO",
    });
  });

  it("RN-AUT-03: rechaza antes de leer nada de la base", async () => {
    const { consultar, memoria } = preparar();

    await expect(consultar(unUsuario({ perfil: "EMPLEADO" }))).rejects.toBeInstanceOf(DomainError);

    expect(memoria.lecturas).toBe(0);
  });

  it("lee dentro de la unidad de trabajo, con el usuario que pide", async () => {
    const { consultar, uow } = preparar();
    const admin = unUsuario({ perfil: "ADMIN" });

    await consultar(admin);

    expect(uow.usuarios).toEqual([admin]);
  });
});
