import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioFranjaNocturnaCategoria } from "./FormularioFranjaNocturnaCategoria";

/** TK-68 · UC-77 · RN-LIQ-49: la franja legal 21:00–06:00 viene precargada y se puede extender, no reducir. */
it("TK-68: precarga la franja legal 21:00–06:00 y explica que no se la puede reducir", () => {
  const accion = vi.fn(async () => ({}));
  render(
    <FormularioFranjaNocturnaCategoria accion={accion} cancelarHref="/personal/categorias/3" />,
  );
  expect(screen.getByLabelText("Inicio de la franja")).toHaveValue("21:00");
  expect(screen.getByLabelText("Fin de la franja")).toHaveValue("06:00");
  expect(screen.getByLabelText("Rige desde")).toBeInTheDocument();
  expect(screen.getByText(/no reducir la legal/)).toBeInTheDocument();
});
