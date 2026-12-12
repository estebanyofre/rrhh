import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import FranjaNocturnaCategoriaPage from "./page";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consultarHistorialCategoria: vi.fn(),
  consultarFranjaNocturnaCategoria: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); } }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.consultarHistorialCategoria.mockResolvedValue({
    id: "3", codigo: "TEC", nombre: "Técnico", modalidad: "MENSUAL", activa: true, precios: [],
  });
  mocks.consultarFranjaNocturnaCategoria.mockResolvedValue([
    {
      id: 9, categoriaId: 3, desdeMinutos: 1200, hastaMinutos: 420,
      vigenteDesde: "2027-03-01", vigenteHasta: null, motivo: "Extensión por CCT", activo: true,
    },
    {
      id: 8, categoriaId: 3, desdeMinutos: 1260, hastaMinutos: 360,
      vigenteDesde: "2027-01-01", vigenteHasta: "2027-02-28", motivo: "Franja inicial", activo: false,
    },
  ]);
});

const abrir = () => FranjaNocturnaCategoriaPage({
  params: Promise.resolve({ id: "3" }),
  searchParams: Promise.resolve({}),
});

/** TK-68 · UC-77: la pantalla propia muestra el historial de franjas y el formulario. */
it("TK-68 · UC-77: muestra la categoría, su historial de franjas y el formulario", async () => {
  render(await abrir());
  expect(screen.getByRole("heading", { name: "Técnico" })).toBeInTheDocument();
  expect(screen.getByText("20:00 a 07:00")).toBeInTheDocument();
  expect(screen.getByText("21:00 a 06:00")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Volver a la categoría" }))
    .toHaveAttribute("href", "/personal/categorias/3");
  expect(screen.getByLabelText("Inicio de la franja")).toBeInTheDocument();
  expect(mocks.consultarFranjaNocturnaCategoria).toHaveBeenCalledWith(
    expect.anything(), 3,
  );
});

it("TK-68 · UC-77 · RN-AUT-03: sin permiso no se consulta nada", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  render(await abrir());
  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarHistorialCategoria).not.toHaveBeenCalled();
  expect(mocks.consultarFranjaNocturnaCategoria).not.toHaveBeenCalled();
});
