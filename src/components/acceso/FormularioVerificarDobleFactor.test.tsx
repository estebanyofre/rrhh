import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FormularioVerificarDobleFactor } from "./FormularioVerificarDobleFactor";

describe("UC-66/UC-67 (TK-56): verificar el ingreso con doble factor", () => {
  it("pide el código de la app y la casilla de recordar el dispositivo", () => {
    render(
      <FormularioVerificarDobleFactor
        accionCodigo={vi.fn().mockResolvedValue({})}
        accionRespaldo={vi.fn().mockResolvedValue({})}
        next="/"
      />,
    );
    expect(screen.getByLabelText(/código de la app/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/recordar este dispositivo/i)).toBeInTheDocument();
    expect(screen.queryByText(/TOTP|aal/i)).not.toBeInTheDocument();
  });

  it("conmuta al código de respaldo y envía esa acción", async () => {
    const accionRespaldo = vi.fn().mockResolvedValue({ error: "El código no es correcto." });
    const accionCodigo = vi.fn().mockResolvedValue({});
    const persona = userEvent.setup();
    render(
      <FormularioVerificarDobleFactor
        accionCodigo={accionCodigo}
        accionRespaldo={accionRespaldo}
        next="/"
      />,
    );

    await persona.click(screen.getByRole("button", { name: /usar un código de respaldo/i }));
    await persona.type(screen.getByLabelText(/código de respaldo/i), "ABCD-1234-EFGH");
    await persona.click(screen.getByRole("button", { name: /^verificar$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no es correcto/i);
    expect(accionRespaldo).toHaveBeenCalledOnce();
    expect(accionCodigo).not.toHaveBeenCalled();
  });
});
