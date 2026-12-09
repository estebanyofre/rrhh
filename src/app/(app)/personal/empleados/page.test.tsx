import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import EmpleadosPage from "./page";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), listarEmpleados: vi.fn(), filtrosEmpleados: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));

it("UC-13: la pantalla envía la búsqueda con el contexto del jefe y muestra el resultado autorizado", async () => {
  const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [2] });
  mocks.actual.mockResolvedValue(jefe);
  mocks.filtrosEmpleados.mockResolvedValue({
    unidades: [{ id: "2", nombre: "Depósito" }], categorias: [{ id: "3", nombre: "Técnica" }],
  });
  mocks.listarEmpleados.mockResolvedValue([{
    id: "1", legajo: "001", nombres: "Ana", apellido: "Paz", dni: "12345678",
    unidad: "Depósito", categoria: "Técnica", fechaIngreso: "2020-01-01", fechaEgreso: null,
  }]);
  render(await EmpleadosPage({ searchParams: Promise.resolve({ buscar: "Ana", unidad: "2", categoria: "3", estado: "activo" }) }));
  expect(mocks.listarEmpleados).toHaveBeenCalledWith(jefe, "Ana", { unidadId: "2", categoriaId: "3", estado: "activo" });
  expect(screen.getByRole("combobox", { name: "Unidad de negocio" })).toHaveValue("2");
  expect(screen.getByRole("searchbox")).toHaveValue("Ana");
  expect(screen.getByRole("table", { name: "Legajos encontrados" })).toHaveTextContent("Ana Paz");
  expect(screen.queryByRole("link", { name: "Nuevo empleado" })).not.toBeInTheDocument();
});
