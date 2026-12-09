import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import LegajoPage from "./page";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), consultarLegajo: vi.fn(), consultarDisciplina: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({
  sesion: mocks, personal: mocks, disciplina: { consultarLegajo: mocks.consultarDisciplina },
}) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); } }));

const abrir = (vista: string) => LegajoPage({
  params: Promise.resolve({ id: "3" }), searchParams: Promise.resolve({ vista }),
});

beforeEach(() => vi.resetAllMocks());

it("UC-13: las pestañas muestran solo el contenido disponible del legajo autorizado", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [2] }));
  mocks.consultarLegajo.mockResolvedValue({
    id: "3", legajo: "0003", nombres: "Ana", apellido: "Paz", dni: "12345678",
    unidad: "Depósito", categoria: "Técnica", fechaIngreso: "2026-01-01", fechaEgreso: null,
    historia: [{ id: "unidad-1", tipo: "UNIDAD", nombre: "Depósito", desde: "2026-01-01", hasta: null }],
  });
  const pantalla = render(await abrir("datos"));
  expect(screen.getByRole("link", { name: "Datos" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("12345678")).toBeInTheDocument();
  expect(screen.queryByText("Historia reciente")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Recibos" })).not.toBeInTheDocument();
  pantalla.rerender(await abrir("historia"));
  expect(screen.getByRole("link", { name: "Historia" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("Unidad de negocio: Depósito")).toBeInTheDocument();
  expect(screen.queryByText("12345678")).not.toBeInTheDocument();
  pantalla.rerender(await abrir("resumen"));
  expect(screen.getByRole("link", { name: "Resumen" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("Historia reciente")).toBeInTheDocument();
});

it.each(["resumen", "datos", "historia", "faltas", "sanciones"])("UC-13 · RN-AUT-04: %s no permite abrir un legajo fuera de alcance", async (vista) => {
  const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [2] });
  mocks.actual.mockResolvedValue(jefe);
  mocks.consultarLegajo.mockResolvedValue(null);
  await expect(abrir(vista)).rejects.toThrow("No encontrado");
  expect(mocks.consultarLegajo).toHaveBeenCalledWith(jefe, 3, vista === "historia");
  expect(mocks.consultarDisciplina).not.toHaveBeenCalled();
});

it.each(["faltas", "sanciones"])("RN-AUT-03: Finanzas no puede abrir la pestaña %s por URL", async (vista) => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "FINANZAS" }));
  render(await abrir(vista));
  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarDisciplina).not.toHaveBeenCalled();
});

it("UC-13 · RN-AUT-03: sin permiso no se consulta ninguna pestaña", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ permisos: [] }));
  render(await abrir("historia"));
  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarLegajo).not.toHaveBeenCalled();
});
