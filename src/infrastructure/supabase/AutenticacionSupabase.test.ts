import { describe, expect, it, vi } from "vitest";
import { AutenticacionSupabase } from "./AutenticacionSupabase";

function preparar(resultados: {
  inicio?: { data: { user: { id: string } | null }; error: unknown };
  cierre?: { error: unknown };
  verificacion?: { error: unknown };
  actualizacion?: { error: unknown };
}) {
  const auth = {
    signInWithPassword: vi.fn().mockResolvedValue(resultados.inicio ?? { data: { user: null }, error: null }),
    signOut: vi.fn().mockResolvedValue(resultados.cierre ?? { error: null }),
    verifyOtp: vi.fn().mockResolvedValue(resultados.verificacion ?? { error: null }),
    updateUser: vi.fn().mockResolvedValue(resultados.actualizacion ?? { error: null }),
  };
  return { autenticacion: new AutenticacionSupabase(auth), auth };
}

describe("adaptador de Supabase Auth", () => {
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
});
