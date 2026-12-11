import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import GlobalError from "./global-error";

it("TK-32: global-error muestra el digest como código de error y permite reintentar", () => {
  const reintentar = vi.fn();
  const error = Object.assign(new Error("falló el layout raíz"), { digest: "dig-global-1" });
  render(<GlobalError error={error} reset={reintentar} />);

  expect(screen.getByText(/Código de error: dig-global-1/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Volver a intentar" }));
  expect(reintentar).toHaveBeenCalledOnce();
});
