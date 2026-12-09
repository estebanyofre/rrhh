import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FormularioAcceso } from "./FormularioAcceso";

describe("formulario de acceso", () => {
  it("UC-01: muestra el error del servidor sin perder los campos", async () => {
    const accion = vi.fn().mockResolvedValue({
      error: "El correo o la contraseña no son correctos.",
      campo: "general",
      email: "persona@rrhh.local",
    });
    const usuario = userEvent.setup();
    render(<FormularioAcceso accion={accion} next="/administracion/unidades" />);

    await usuario.type(screen.getByLabelText("Correo"), "persona@rrhh.local");
    await usuario.type(screen.getByLabelText("Contraseña"), "incorrecta");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El correo o la contraseña no son correctos.",
    );
    expect(screen.getByLabelText("Correo")).toHaveValue("persona@rrhh.local");
    expect(accion).toHaveBeenCalledOnce();
  });

  it("UC-01: deshabilita los campos mientras se envía", async () => {
    let resolver: ((estado: { error: null }) => void) | undefined;
    const accion = vi.fn().mockImplementation(
      () => new Promise((resolve) => {
        resolver = resolve;
      }),
    );
    const usuario = userEvent.setup();
    render(<FormularioAcceso accion={accion} next="/" />);

    await usuario.type(screen.getByLabelText("Correo"), "persona@rrhh.local");
    await usuario.type(screen.getByLabelText("Contraseña"), "secreto");
    await usuario.click(screen.getByRole("button", { name: "Entrar" }));

    expect(screen.getByLabelText("Correo")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Entrando…" })).toHaveAttribute("aria-busy", "true");
    resolver?.({ error: null });
  });
});
