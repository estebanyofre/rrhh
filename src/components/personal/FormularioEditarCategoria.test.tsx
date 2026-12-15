import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormularioEditarCategoria } from "./FormularioEditarCategoria";

const guardar = vi.fn(async () => ({}));

const precioAbierto = { importe: "3500,00", vigenteDesde: "2027-01-01" };

describe("formulario de edición de categoría", () => {
  it("RN-CAT-07 · M1.3: si el precio ya se usó, no se puede corregir pero el nombre sigue editable y se ofrece agregar un nuevo precio", () => {
    render(
      <FormularioEditarCategoria
        accion={guardar}
        nuevoPrecioHref="/personal/categorias/7#nuevo-precio"
        iniciales={{ nombre: "Técnico", precio: { ...precioAbierto, enUso: true } }}
      />,
    );

    expect(screen.getByLabelText("Nombre")).not.toBeDisabled();
    expect(screen.getByLabelText("Importe en pesos")).toBeDisabled();
    expect(screen.getByLabelText(/Vigente desde/)).toBeDisabled();
    expect(screen.getByText(/ya se usó en una planilla/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Agregar nuevo precio" }))
      .toHaveAttribute("href", "/personal/categorias/7#nuevo-precio");
  });

  it("UC-10: si el precio no se usó, importe y vigencia se pueden corregir", () => {
    render(
      <FormularioEditarCategoria
        accion={guardar}
        iniciales={{ nombre: "Técnico", precio: { ...precioAbierto, enUso: false } }}
      />,
    );

    expect(screen.getByLabelText("Nombre")).not.toBeDisabled();
    expect(screen.getByLabelText("Importe en pesos")).not.toBeDisabled();
    expect(screen.getByLabelText(/Vigente desde/)).not.toBeDisabled();
    // ADR 0008: la fecha se selecciona; el control muestra DD/MM/AAAA según el navegador.
    // ADR 0008: la fecha se muestra como DD/MM/AAAA y el formulario envía ISO.
    expect(screen.getByLabelText(/Vigente desde/)).toHaveValue("01/01/2027");
    expect(screen.getByLabelText(/Vigente desde/)).toHaveAttribute("type", "text");
    expect(document.querySelector('input[name="vigenteDesde"]')).toHaveValue("2027-01-01");
    expect(screen.queryByText(/ya se usó en una planilla/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Agregar nuevo precio" })).not.toBeInTheDocument();
  });

  it("UC-10 · RN-CAT-10: sin precio abierto solo se edita el nombre", () => {
    render(
      <FormularioEditarCategoria accion={guardar} iniciales={{ nombre: "Técnico", precio: null }} />,
    );

    expect(screen.getByLabelText("Nombre")).not.toBeDisabled();
    expect(screen.queryByLabelText("Importe en pesos")).not.toBeInTheDocument();
    expect(screen.getByText(/no tiene un precio abierto/)).toBeInTheDocument();
  });
});
