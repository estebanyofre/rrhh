import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormularioNuevoPrecio } from "./FormularioNuevoPrecio";

const guardar = vi.fn(async () => ({}));

describe("formulario de nuevo precio", () => {
  it("UC-11 · ADR 0008: el inicio se selecciona con el selector de fecha propio DD/MM/AAAA", () => {
    render(<FormularioNuevoPrecio accion={guardar} />);

    const inicio = screen.getByLabelText(/Inicio del nuevo precio/);
    expect(inicio).toHaveAttribute("type", "text");
    expect(inicio).toHaveAttribute("placeholder", "DD/MM/AAAA");
    expect(screen.getByLabelText("Importe en pesos")).toBeInTheDocument();
  });
});
