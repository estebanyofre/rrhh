import { beforeEach, describe, expect, it, vi } from "vitest";
import { aceptarInvitacion } from "./acciones";

const mocks = vi.hoisted(() => ({
  verificarInvitacion: vi.fn(),
  actualizarPassword: vi.fn(),
  cerrarSesion: vi.fn(),
  actual: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ autenticacion: mocks, sesion: mocks }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

beforeEach(() => vi.resetAllMocks());

describe("aceptar invitación", () => {
  it("UC-01: valida la contraseña antes de consumir el enlace", async () => {
    const datos = new FormData();
    datos.set("password", "corta");
    expect((await aceptarInvitacion("token", "invite", { error: null }, datos))?.error).toBeTruthy();
    expect(mocks.verificarInvitacion).not.toHaveBeenCalled();
  });

  it("UC-01: si la invitación no es válida no cambia la contraseña de la sesión existente", async () => {
    mocks.verificarInvitacion.mockResolvedValue(false);
    const datos = new FormData();
    datos.set("password", "Nueva.2026!");
    expect((await aceptarInvitacion("token", "invite", { error: null }, datos))?.error).toBeTruthy();
    expect(mocks.verificarInvitacion).toHaveBeenCalledWith("token", "invite");
    expect(mocks.actualizarPassword).not.toHaveBeenCalled();
  });

  it("RN-AUT-02: la invitación de un usuario inactivo no permite cambiar la contraseña", async () => {
    mocks.verificarInvitacion.mockResolvedValue(true);
    mocks.actual.mockResolvedValue(null);
    const datos = new FormData();
    datos.set("password", "Nueva.2026!");
    expect((await aceptarInvitacion("token", "invite", { error: null }, datos))?.error).toBeTruthy();
    expect(mocks.actualizarPassword).not.toHaveBeenCalled();
    expect(mocks.cerrarSesion).toHaveBeenCalledOnce();
  });
});
