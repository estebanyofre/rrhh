import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ListaUnidades } from "./ListaUnidades";

const unidades = [
  { id: 1, codigo: "ADM", nombre: "Administración", activa: true },
  { id: 2, codigo: "DEP", nombre: "Depósito", activa: false },
];

describe("lista de unidades de negocio", () => {
  it("muestra el conteo, el código, el nombre y el estado de cada unidad", () => {
    render(<ListaUnidades unidades={unidades} />);

    expect(screen.getByRole("heading", { name: "Unidades de negocio" })).toBeInTheDocument();
    expect(screen.getByText("2 unidades · 1 activa")).toBeInTheDocument();
    const tabla = screen.getByRole("table", { name: "Unidades de negocio" });
    expect(within(tabla).getByText("ADM")).toBeInTheDocument();
    expect(within(tabla).getByText("Administración")).toBeInTheDocument();
    expect(within(tabla).getByText("Activa")).toBeInTheDocument();
    expect(within(tabla).getByText("DEP")).toBeInTheDocument();
    expect(within(tabla).getByText("Depósito")).toBeInTheDocument();
    expect(within(tabla).getByText("Inactiva")).toBeInTheDocument();

    const tarjetas = screen.getByRole("list", { name: "Unidades de negocio en tarjetas" });
    expect(within(tarjetas).getByText("ADM")).toBeInTheDocument();
    expect(within(tarjetas).getByText("Administración")).toBeInTheDocument();
    expect(within(tarjetas).getByText("Inactiva")).toBeInTheDocument();
  });

  it("muestra un estado vacío cuando todavía no hay unidades", () => {
    render(<ListaUnidades unidades={[]} />);

    expect(screen.getByText("Todavía no hay unidades de negocio")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Unidades de negocio" })).not.toBeInTheDocument();
  });
});
