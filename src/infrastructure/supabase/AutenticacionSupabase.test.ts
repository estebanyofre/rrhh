import { describe, expect, it, vi } from "vitest";
import { AutenticacionSupabase } from "./AutenticacionSupabase";

function preparar(resultados: {
  inicio?: { data: { user: { id: string } | null }; error: unknown };
  cierre?: { error: unknown };
  verificacion?: { error: unknown };
  actualizacion?: { error: unknown };
  restablecimiento?: { data: unknown; error: unknown };
} = {}) {
  const auth = {
    signInWithPassword: vi.fn().mockResolvedValue(resultados.inicio ?? { data: { user: null }, error: null }),
    signOut: vi.fn().mockResolvedValue(resultados.cierre ?? { error: null }),
    verifyOtp: vi.fn().mockResolvedValue(resultados.verificacion ?? { error: null }),
    updateUser: vi.fn().mockResolvedValue(resultados.actualizacion ?? { error: null }),
    resetPasswordForEmail: vi.fn().mockResolvedValue(resultados.restablecimiento ?? { data: {}, error: null }),
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: "11111111-1111-4111-8111-111111111111" } }, error: null }),
  };
  return { autenticacion: new AutenticacionSupabase(auth, "https://app.example/auth/aceptar"), auth };
}

describe("adaptador de Supabase Auth", () => {
  it("RN-MCP-01: cerrar la sesión web no revoca otras sesiones OAuth", async () => {
    const { autenticacion, auth } = preparar();
    await autenticacion.cerrarSesion();
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
  });

  it("UC-01: devuelve el usuario sólo si Auth acepta las credenciales", async () => {
    const { autenticacion, auth } = preparar({
      inicio: { data: { user: { id: "11111111-1111-4111-8111-111111111111" } }, error: null },
    });

    await expect(autenticacion.iniciarSesion("persona@rrhh.local", "secreto")).resolves.toBe(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "persona@rrhh.local",
      password: "secreto",
    });
  });

  it("UC-01: con error o identificador inválido no devuelve usuario", async () => {
    const conError = preparar({ inicio: { data: { user: null }, error: new Error("credenciales") } });
    await expect(conError.autenticacion.iniciarSesion("persona@rrhh.local", "mala")).resolves.toBeNull();

    const invalido = preparar({ inicio: { data: { user: { id: "no-es-uuid" } }, error: null } });
    await expect(invalido.autenticacion.iniciarSesion("persona@rrhh.local", "secreto")).resolves.toBeNull();
  });

  it("UC-01: verifica la invitación con el token y el tipo recibidos", async () => {
    const { autenticacion, auth } = preparar({});
    await expect(autenticacion.verificarInvitacion("hash", "invite")).resolves.toBe(true);
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash", type: "invite" });
  });

  it("UC-01: informa si no se pudo cambiar la contraseña", async () => {
    const { autenticacion } = preparar({ actualizacion: { error: new Error("débil") } });
    await expect(autenticacion.actualizarPassword("corta")).resolves.toBe(false);
  });

  it("UC-59: pide el correo de recuperación redirigiendo a aceptar con el enlace", async () => {
    const { autenticacion, auth } = preparar();
    await expect(autenticacion.solicitarRecuperacion("persona@rrhh.local")).resolves.toBe(true);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledExactlyOnceWith("persona@rrhh.local", {
      redirectTo: "https://app.example/auth/aceptar",
    });
  });

  it("TK-56 · RN-AUT-21: la recuperación con doble factor cambia la clave por la API de administración sobre la identidad verificada", async () => {
    const { autenticacion, auth } = preparar({});
    const updateUserById = vi.fn().mockResolvedValue({ error: null });
    const conAdmin = new AutenticacionSupabase(auth, "https://app.example/auth/aceptar", { updateUserById });
    await expect(conAdmin.actualizarPasswordRecuperada("Nueva.2026!")).resolves.toBe(true);
    expect(updateUserById).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", { password: "Nueva.2026!" });
    // Sin clave de administración configurada vuelve a la sesión actual.
    await expect(autenticacion.actualizarPasswordRecuperada("Nueva.2026!")).resolves.toBe(true);
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "Nueva.2026!" });
  });

  it("UC-59 · RN-AUT-16: un error del proveedor devuelve falso sin filtrar el motivo", async () => {
    const { autenticacion } = preparar({ restablecimiento: { data: null, error: { code: "user_not_found" } } });
    await expect(autenticacion.solicitarRecuperacion("nadie@rrhh.local")).resolves.toBe(false);
  });
});
