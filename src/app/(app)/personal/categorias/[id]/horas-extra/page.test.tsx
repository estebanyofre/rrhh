import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import HorasExtraCategoriaPage from "./page";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consultarHistorialCategoria: vi.fn(),
  consultarHorasExtraCategoria: vi.fn(),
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
  mocks.consultarHorasExtraCategoria.mockResolvedValue([
    {
      id: 9, categoriaId: 3, modalidadCategoria: "MENSUAL", alcance: "MENSUAL",
      umbralMinutos: 11520, divisorHoras: 200, vigenteDesde: "2027-03-01",
      vigenteHasta: null, motivo: "Pasa a mensual", activo: true,
    },
    {
      id: 8, categoriaId: 3, modalidadCategoria: "MENSUAL", alcance: "DIARIO",
      umbralMinutos: 480, divisorHoras: 240, vigenteDesde: "2027-01-01",
      vigenteHasta: "2027-02-28", motivo: "Criterio inicial", activo: false,
    },
  ]);
});

const abrir = () => HorasExtraCategoriaPage({
  params: Promise.resolve({ id: "3" }),
  searchParams: Promise.resolve({}),
});

/** TK-67: la pantalla propia muestra el historial y la nueva configuración. */
it("TK-67: muestra la categoría, su historial de horas extra y el formulario", async () => {
  render(await abrir());
  expect(screen.getByRole("heading", { name: "Técnico" })).toBeInTheDocument();
  expect(screen.getAllByText(/Mensual/).length).toBeGreaterThan(0);
  expect(screen.getByText(/11520 minutos/)).toBeInTheDocument();
  expect(screen.getByText(/Divisor: 200/)).toBeInTheDocument();
  expect(screen.getByText(/480 minutos/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Volver a la categoría" }))
    .toHaveAttribute("href", "/personal/categorias/3");
  expect(screen.getByLabelText("Divisor de horas")).toBeInTheDocument();
  expect(mocks.consultarHorasExtraCategoria).toHaveBeenCalledWith(
    expect.anything(), 3,
  );
});

it("TK-67 · RN-AUT-03: sin permiso no se consulta nada", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  render(await abrir());
  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarHistorialCategoria).not.toHaveBeenCalled();
  expect(mocks.consultarHorasExtraCategoria).not.toHaveBeenCalled();
});
