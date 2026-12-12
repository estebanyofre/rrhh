import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ListaUsuarios } from "./ListaUsuarios";
import type { UsuarioResumen } from "@/application/identidad/ListarUsuarios";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const usuario: UsuarioResumen = {
  id: "00000000-0000-4000-8000-000000000201",
  nombre: "Ana Paz",
  email: "ana@rrhh.local",
  perfil: "EMPLEADO",
  unidades: [],
  activo: true,
  estado: "ACTIVA",
  ultimoAccesoEn: null,
  dobleFactorActivo: false,
};

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false; });
});

describe("lista de usuarios", () => {
  it("UC-60: quien puede restablecer ve la acción y el enlace generado una vez", async () => {
    const enlace = "https://app.example/auth/aceptar?token_hash=tok123&type=recovery";
    const accionRecuperacion = vi.fn().mockResolvedValue({ enlace });
    const persona = userEvent.setup();
    render(
      <ListaUsuarios
        usuarios={[usuario]}
        puedeEditar={false}
        puedeRestablecer
        accionRecuperacion={accionRecuperacion}
      />,
    );

    // La lista renderiza la vista móvil y la de escritorio: hay un botón por vista.
    await persona.click(screen.getAllByRole("button", { name: /restablecer contraseña/i })[0]!);
    await persona.click(screen.getAllByRole("button", { name: "Sí, generar enlace" })[0]!);

    expect(await screen.findByLabelText(/enlace de recuperación/i)).toHaveValue(enlace);
    expect(accionRecuperacion).toHaveBeenCalledOnce();
  });

  it("UC-60: sin permiso de restablecimiento, la acción no se muestra", () => {
    render(<ListaUsuarios usuarios={[usuario]} puedeEditar={false} />);
    expect(screen.queryByRole("button", { name: /restablecer contraseña/i })).not.toBeInTheDocument();
  });

  it("UC-71: con el doble factor activo se ofrece restablecerlo y muestra el estado", async () => {
    const accionRestablecerDobleFactor = vi.fn().mockResolvedValue({});
    const persona = userEvent.setup();
    render(
      <ListaUsuarios
        usuarios={[{ ...usuario, dobleFactorActivo: true }]}
        puedeEditar={false}
        puedeRestablecer
        accionRestablecerDobleFactor={accionRestablecerDobleFactor}
      />,
    );

    expect(screen.getAllByText("Activo").length).toBeGreaterThan(0);
    await persona.click(screen.getAllByRole("button", { name: /restablecer doble factor/i })[0]!);
    await persona.click(screen.getAllByRole("button", { name: "Sí, restablecer" })[0]!);
    expect(accionRestablecerDobleFactor).toHaveBeenCalledOnce();
  });

  it("UC-71: sin el doble factor activo no se ofrece restablecerlo", () => {
    render(
      <ListaUsuarios
        usuarios={[usuario]}
        puedeEditar={false}
        puedeRestablecer
        accionRestablecerDobleFactor={vi.fn().mockResolvedValue({})}
      />,
    );
    expect(screen.queryByRole("button", { name: /restablecer doble factor/i })).not.toBeInTheDocument();
    expect(screen.getAllByText("Sin activar").length).toBeGreaterThan(0);
  });
});
