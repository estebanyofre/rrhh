import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import UnidadesPage from "./page";

const mocks = vi.hoisted(() => ({
  sesionActual: vi.fn(),
  listarUnidades: vi.fn(),
}));

vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({
    sesion: { actual: mocks.sesionActual },
    organizacion: { listarUnidades: mocks.listarUnidades },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

beforeEach(() => {
  mocks.sesionActual.mockReset();
  mocks.listarUnidades.mockReset();
});

describe("pantalla de unidades de negocio", () => {
  it("lista las unidades cuando hay sesión y permiso", async () => {
    mocks.sesionActual.mockResolvedValue(unUsuario({ perfil: "ADMIN" }));
    mocks.listarUnidades.mockResolvedValue([
      { id: 1, codigo: "ADM", nombre: "Administración", activa: true },
      { id: 2, codigo: "DEP", nombre: "Depósito", activa: false },
    ]);

    render(await UnidadesPage());

    expect(screen.getByRole("heading", { name: "Unidades de negocio" })).toBeInTheDocument();
    expect(screen.getByText("2 unidades · 1 activa")).toBeInTheDocument();
    const tabla = screen.getByRole("table", { name: "Unidades de negocio" });
    expect(within(tabla).getByText("ADM")).toBeInTheDocument();
    expect(within(tabla).getByText("Depósito")).toBeInTheDocument();
  });

  it("pide iniciar sesión cuando no hay contexto", async () => {
    mocks.sesionActual.mockResolvedValue(null);

    render(await UnidadesPage());

    expect(screen.getByRole("heading", { name: "Necesitás iniciar sesión" })).toBeInTheDocument();
    expect(mocks.listarUnidades).not.toHaveBeenCalled();
  });

  it("muestra sin permiso cuando el caso de uso rechaza por AUT-SIN-PERMISO", async () => {
    mocks.sesionActual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
    mocks.listarUnidades.mockRejectedValue(
      new DomainError("AUT-SIN-PERMISO", { permiso: "organizacion:administrar" }),
    );

    render(await UnidadesPage());

    expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Unidades de negocio" })).not.toBeInTheDocument();
  });
});
