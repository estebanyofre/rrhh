import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ErrorPagina from "./error";
import Cargando from "./loading";

it("T7.1: anuncia la carga y ofrece recuperarse de un error de página", () => {
  const { rerender } = render(<Cargando />);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando…");
  const reintentar = vi.fn();
  rerender(<ErrorPagina reset={reintentar} />);
  expect(screen.getByRole("alert")).toHaveTextContent("No se pudo cargar la página");
  fireEvent.click(screen.getByRole("button", { name: "Volver a intentar" }));
  expect(reintentar).toHaveBeenCalledOnce();
  expect(screen.getByRole("link", { name: "Ir a Inicio" })).toHaveAttribute("href", "/");
});
