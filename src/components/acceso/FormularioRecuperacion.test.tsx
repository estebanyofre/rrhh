import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FormularioRecuperacion } from "./FormularioRecuperacion";

describe("formulario de recuperación", () => {
  it("UC-59: envía el correo y muestra el aviso genérico", async () => {
    const accion = vi.fn().mockResolvedValue({ enviada: true });
    const usuario = userEvent.setup();
    render(<FormularioRecuperacion accion={accion} />);

    await usuario.type(screen.getByLabelText("Correo"), "persona@rrhh.local");
    await usuario.click(screen.getByRole("button", { name: "Enviar enlace" }));

    expect(await screen.findByRole("status")).toHaveTextContent(/si el correo está registrado/i);
    expect(accion).toHaveBeenCalledOnce();
  });

  it("UC-59 · RN-AUT-16: muestra el error de formato junto al campo", async () => {
    const accion = vi.fn().mockResolvedValue({ error: "Ingresá un correo válido." });
    const usuario = userEvent.setup();
    render(<FormularioRecuperacion accion={accion} />);

    await usuario.type(screen.getByLabelText("Correo"), "mal");
    await usuario.click(screen.getByRole("button", { name: "Enviar enlace" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Ingresá un correo válido.");
  });
});
