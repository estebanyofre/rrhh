import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { MemoriaOrganizacionRepository } from "@/infrastructure/persistence/memoria/MemoriaOrganizacionRepository";
import { UnidadDeTrabajoMemoria } from "@/infrastructure/persistence/memoria/UnidadDeTrabajoMemoria";
import { unaUnidad } from "@/testing/unidad";
import { unUsuario } from "@/testing/usuario";
import { crearListarUnidades } from "./ListarUnidades";

function preparar() {
  const memoria = new MemoriaOrganizacionRepository([
    unaUnidad(1, "ADM", "Administración", true),
    unaUnidad(2, "COM", "Comercial", true),
    unaUnidad(3, "OLD", "Depósito", false),
  ]);
  const uow = new UnidadDeTrabajoMemoria({ organizacion: memoria });
  return { listar: crearListarUnidades(uow), memoria, uow };
}

describe("listar unidades de negocio", () => {
  it("devuelve cada unidad con su código, su nombre y su estado", async () => {
    const { listar } = preparar();

    await expect(listar(unUsuario({ perfil: "ADMIN" }))).resolves.toEqual([
      { id: 1, codigo: "ADM", nombre: "Administración", activa: true },
      { id: 2, codigo: "COM", nombre: "Comercial", activa: true },
      { id: 3, codigo: "OLD", nombre: "Depósito", activa: false },
    ]);
  });

  it("devuelve una lista vacía cuando no hay unidades", async () => {
    const uow = new UnidadDeTrabajoMemoria({ organizacion: new MemoriaOrganizacionRepository([]) });

    await expect(crearListarUnidades(uow)(unUsuario({ perfil: "ADMIN" }))).resolves.toEqual([]);
  });

  it("RN-AUT-03: rechaza con AUT-SIN-PERMISO a quien no administra la organización", async () => {
    const { listar } = preparar();

    await expect(listar(unUsuario({ perfil: "EMPLEADO" }))).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });

  it("RN-AUT-03: rechaza antes de leer nada de la base", async () => {
    const { listar, memoria } = preparar();

    await expect(listar(unUsuario({ perfil: "RRHH" }))).rejects.toBeInstanceOf(DomainError);

    expect(memoria.lecturas).toBe(0);
  });

  it("lee dentro de la unidad de trabajo, con el usuario que pide", async () => {
    const { listar, uow } = preparar();
    const admin = unUsuario({ perfil: "ADMIN" });

    await listar(admin);

    expect(uow.usuarios).toEqual([admin]);
  });
});
