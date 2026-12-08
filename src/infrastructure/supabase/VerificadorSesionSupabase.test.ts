import { describe, expect, it, vi } from "vitest";
import { VerificadorSesionSupabase } from "./VerificadorSesionSupabase";

describe("verificador de sesión Supabase", () => {
  it("obtiene la identidad verificada por Auth", async () => {
    const getUser = vi.fn(async () => ({
      data: { user: { id: "00000000-0000-4000-8000-000000000001" } },
      error: null,
    }));
    await expect(new VerificadorSesionSupabase({ getUser }).verificar()).resolves.toBe("00000000-0000-4000-8000-000000000001");
    expect(getUser).toHaveBeenCalledOnce();
  });

  it("rechaza errores de Auth y respuestas con identidad inválida", async () => {
    await expect(new VerificadorSesionSupabase({
      getUser: async () => ({ data: { user: null }, error: new Error("sin sesión") }),
    }).verificar()).resolves.toBeNull();
    await expect(new VerificadorSesionSupabase({
      getUser: async () => ({ data: { user: { id: "inválido" } }, error: null }),
    }).verificar()).resolves.toBeNull();
  });
});
