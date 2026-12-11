import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioEmpleado } from "./FormularioEmpleado";

const accion = vi.fn(async () => ({}));

it("UC-06 · UC-41: el alta ofrece crear y continuar al horario además del flujo previo", () => {
  render(<FormularioEmpleado accion={accion} opciones={{
    empresaId: "1",
    unidades: [{ id: "2", nombre: "Depósito" }],
    categorias: [{ id: "3", nombre: "Administrativo" }],
    formasPago: [{ id: "4", nombre: "Dependencia 100%" }],
  }} />);
  expect(screen.getByRole("button", { name: "Crear legajo" })).toBeInTheDocument();
  const botonHorario = screen.getByRole("button", { name: "Crear legajo y configurar horario" });
  expect(botonHorario).toHaveAttribute("name", "continuarHorario");
  expect(botonHorario).toHaveAttribute("value", "1");
});

it("UC-07: la edición no muestra los botones de alta ni la marca de horario", () => {
  render(<FormularioEmpleado accion={accion} />);
  expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Crear legajo" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Crear legajo y configurar horario" })).not.toBeInTheDocument();
});
