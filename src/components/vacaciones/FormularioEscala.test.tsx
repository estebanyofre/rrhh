import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioEscala } from "./FormularioEscala";

const inicial = [
  { aniosDesde: 0, aniosHasta: 4, dias: 14 },
  { aniosDesde: 5, aniosHasta: null, dias: 21 },
];

it("UC-22 · RN-VAC-01: ajusta el inicio siguiente y divide el tramo sin tope al agregar", async () => {
  const accion = vi.fn().mockResolvedValue({ guardada: true });
  render(<FormularioEscala inicial={inicial} accion={accion} />);

  fireEvent.change(screen.getByLabelText("Hasta (años), tramo 1"), { target: { value: "5" } });
  expect(screen.getByText("6 años o más")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Agregar tramo" }));
  fireEvent.change(screen.getByLabelText("Hasta (años), tramo 2"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Días corridos, tramo 2"), { target: { value: "18" } });
  expect(screen.getByText("10 años o más")).toBeInTheDocument();
  expect(screen.getByLabelText("Días corridos, tramo 3")).toHaveValue(21);

  fireEvent.click(screen.getByRole("button", { name: "Guardar escala" }));
  await waitFor(() => expect(accion).toHaveBeenCalledOnce());
  expect(accion.mock.calls[0]?.[1].get("escala")).toBe("0,5,14\n6,9,18\n10,,21");
  expect(await screen.findByText("Escala guardada.")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Quitar tramo 2" }));
  expect(screen.getByText("6 años o más")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Descartar cambios" }));
  expect(screen.getByText("10 años o más")).toBeInTheDocument();
});

it("UC-22: señala el campo inválido y conserva el borrador ante un error del servidor", async () => {
  const accion = vi.fn().mockResolvedValue({ error: "No se pudo guardar." });
  render(<FormularioEscala inicial={inicial} accion={accion} />);

  const tope = screen.getByLabelText("Hasta (años), tramo 1");
  fireEvent.change(tope, { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar escala" }));
  expect(tope).toHaveAttribute("aria-invalid", "true");
  expect(tope).toHaveFocus();
  expect(accion).not.toHaveBeenCalled();

  fireEvent.change(tope, { target: { value: "6" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar escala" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo guardar.");
  expect(tope).toHaveValue(6);
  expect(screen.getByText("7 años o más")).toBeInTheDocument();
});
