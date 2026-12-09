import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NoEncontrado } from "./NoEncontrado";
import { SesionRequerida } from "./SesionRequerida";
import { SinPermiso } from "./SinPermiso";

describe("estados de acceso", () => {
  it("sin permiso explica a quién pedir acceso y vuelve al inicio", () => {
    render(<SinPermiso />);

    expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
    expect(screen.getByText(/pedile a quien administra los usuarios/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  });

  it("sin sesión ofrece ir al acceso", () => {
    render(<SesionRequerida />);

    expect(screen.getByRole("heading", { name: "Necesitás iniciar sesión" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir al acceso" })).toHaveAttribute("href", "/login");
  });

  it("no encontrado explica el estado y vuelve al inicio", () => {
    render(<NoEncontrado />);

    expect(screen.getByRole("heading", { name: "No encontrado" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  });
});
