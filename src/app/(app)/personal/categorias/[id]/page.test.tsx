import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import CategoriaPage from "./page";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), consultarHistorialCategoria: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); } }));

beforeEach(() => vi.resetAllMocks());

const abrir = () => CategoriaPage({ params: Promise.resolve({ id: "7" }), searchParams: Promise.resolve({}) });

const historial = (enUso: boolean) => ({
  id: "7", codigo: "TEC", nombre: "Técnico", modalidad: "MENSUAL", activa: true,
  precios: [
    {
      id: "11", importe: "3500.00", vigenteDesde: "2027-01-01", vigenteHasta: null, motivo: null, enUso,
    },
    {
      id: "10", importe: "3000.00", vigenteDesde: "2026-01-01", vigenteHasta: "2026-12-31", motivo: null, enUso: false,
    },
  ],
});

it("RN-CAT-07 · M1.3: el detalle indica que el precio en uso está protegido y ofrece agregar un nuevo precio", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.consultarHistorialCategoria.mockResolvedValue(historial(true));
  render(await abrir());

  expect(screen.getByText(/Precio protegido/)).toBeInTheDocument();
  expect(screen.getByText(/ya se usó en una planilla/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Agregar nuevo precio" })).toHaveAttribute("href", "#nuevo-precio");
  expect(document.getElementById("nuevo-precio")).not.toBeNull();
});

it("M1.3: un precio abierto sin uso no se muestra como protegido y el formulario de nuevo precio sigue disponible", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.consultarHistorialCategoria.mockResolvedValue(historial(false));
  render(await abrir());

  expect(screen.queryByText(/Precio protegido/)).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Nuevo precio" })).toBeInTheDocument();
});

it("RN-AUT-03: sin permiso no se consulta el historial de precios", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  render(await abrir());

  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarHistorialCategoria).not.toHaveBeenCalled();
});
