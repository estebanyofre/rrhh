import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioIncidenciaPresentismo } from "./FormularioIncidenciaPresentismo";

/** TK-67: la carga normal de una tardanza o salida anticipada en Horas. */
it("TK-67: pide fecha, tipo, minutos y estado para el empleado elegido", () => {
  const accion = vi.fn(async () => ({}));
  render(<FormularioIncidenciaPresentismo empleadoId={7} accion={accion} />);

  expect(screen.getByLabelText("Fecha")).toBeInTheDocument();
  expect(screen.getByLabelText("Tipo")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Tardanza" })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Salida anticipada" })).toBeInTheDocument();
  expect(screen.getByLabelText("Minutos")).toBeInTheDocument();
  expect(screen.getByLabelText("Estado")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Confirmada" })).toBeInTheDocument();
  expect(screen.getByLabelText("Motivo (opcional)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Registrar incidencia" })).toBeInTheDocument();
  expect(screen.getByText(/prorrateo por horas del presentismo/)).toBeInTheDocument();
});
