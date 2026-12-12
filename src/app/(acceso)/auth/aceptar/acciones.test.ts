import { beforeEach, describe, expect, it, vi } from "vitest";
import { aceptarInvitacion } from "./acciones";

const mocks = vi.hoisted(() => ({
  verificarInvitacion: vi.fn(),
  actualizarPassword: vi.fn(),
  actualizarPasswordRecuperada: vi.fn(),
  cerrarSesion: vi.fn(),
  actual: vi.fn(),
  verificar: vi.fn(),
  revocarDatosAlCambiarClave: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ autenticacion: mocks, sesion: mocks, dobleFactor: mocks }),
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

  function datosCon(password: string) {
    const datos = new FormData();
    datos.set("password", password);
    return datos;
  }

  it("UC-59 · RN-AUT-15: el enlace de recuperación cambia la clave y entra a la empresa activa", async () => {
    mocks.verificarInvitacion.mockResolvedValue(true);
    mocks.actualizarPasswordRecuperada.mockResolvedValue(true);
    mocks.verificar.mockResolvedValue("00000000-0000-4000-8000-000000000105");
    mocks.actual.mockResolvedValue({ esSuperAdmin: false, empresaId: 1 });
    await aceptarInvitacion("token", "recovery", { error: null }, datosCon("Nueva.2026!"));
    expect(mocks.verificarInvitacion).toHaveBeenCalledWith("token", "recovery");
    expect(mocks.actualizarPasswordRecuperada).toHaveBeenCalledWith("Nueva.2026!");
    // TK-56 · RN-AUT-21: la clave nueva revoca dispositivos y sesiones verificadas.
    expect(mocks.revocarDatosAlCambiarClave).toHaveBeenCalledWith("00000000-0000-4000-8000-000000000105");
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  it("UC-59 · RN-AUT-15: sin acceso activo la clave cambia pero no se reactiva el acceso", async () => {
    mocks.verificarInvitacion.mockResolvedValue(true);
    mocks.actualizarPasswordRecuperada.mockResolvedValue(true);
    mocks.verificar.mockResolvedValue("00000000-0000-4000-8000-000000000105");
    mocks.actual.mockResolvedValue(null);
    await aceptarInvitacion("token", "recovery", { error: null }, datosCon("Nueva.2026!"));
    expect(mocks.actualizarPasswordRecuperada).toHaveBeenCalledOnce();
    expect(mocks.cerrarSesion).toHaveBeenCalledOnce();
    expect(mocks.redirect).toHaveBeenCalledWith("/login?motivo=clave-cambiada-sin-acceso");
  });

  it("UC-59: el super admin vuelve a plataforma y quien no eligió empresa, a elegirla", async () => {
    mocks.verificarInvitacion.mockResolvedValue(true);
    mocks.actualizarPasswordRecuperada.mockResolvedValue(true);
    mocks.verificar.mockResolvedValue("00000000-0000-4000-8000-000000000100");
    mocks.actual.mockResolvedValue({ esSuperAdmin: true, empresaId: null });
    await aceptarInvitacion("token", "recovery", { error: null }, datosCon("Nueva.2026!"));
    expect(mocks.redirect).toHaveBeenCalledWith("/plataforma");

    vi.clearAllMocks();
    mocks.verificarInvitacion.mockResolvedValue(true);
    mocks.actualizarPasswordRecuperada.mockResolvedValue(true);
    mocks.verificar.mockResolvedValue("00000000-0000-4000-8000-000000000105");
    mocks.actual.mockResolvedValue({ esSuperAdmin: false, empresaId: null });
    await aceptarInvitacion("token", "recovery", { error: null }, datosCon("Nueva.2026!"));
    expect(mocks.redirect).toHaveBeenCalledWith("/empresas");
  });

  it("UC-59: un enlace de recuperación vencido no cambia la clave y lo dice como recuperación", async () => {
    mocks.verificarInvitacion.mockResolvedValue(false);
    const resultado = await aceptarInvitacion("token", "recovery", { error: null }, datosCon("Nueva.2026!"));
    expect(resultado?.error).toMatch(/restablecer/);
    expect(mocks.actualizarPassword).not.toHaveBeenCalled();
  });
});
