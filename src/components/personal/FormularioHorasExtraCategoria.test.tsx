import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioHorasExtraCategoria } from "./FormularioHorasExtraCategoria";

/** TK-67: el divisor solo se pide en categorías de modalidad mensual. */
it("TK-67: una categoría mensual pide divisor; una horaria explica que no lo lleva", () => {
  const accion = vi.fn(async () => ({}));
  const { rerender } = render(
    <FormularioHorasExtraCategoria accion={accion} modalidadCategoria="MENSUAL" cancelarHref="/personal/categorias/3" />,
  );
  expect(screen.getByLabelText("Divisor de horas")).toBeInTheDocument();
  expect(screen.getByLabelText("Umbral en minutos")).toBeInTheDocument();
  expect(screen.getByLabelText("Criterio")).toBeInTheDocument();

  rerender(
    <FormularioHorasExtraCategoria accion={accion} modalidadCategoria="HORARIA" cancelarHref="/personal/categorias/3" />,
  );
  expect(screen.queryByLabelText("Divisor de horas")).not.toBeInTheDocument();
  expect(screen.getByText(/no lleva divisor/)).toBeInTheDocument();
});
