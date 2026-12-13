import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { proxy } from "./proxy";
import { actualizarSesion } from "@/infrastructure/supabase/actualizarSesion";

vi.mock("@/infrastructure/supabase/actualizarSesion", () => ({ actualizarSesion: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://supabase.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "clave-de-prueba");
  vi.mocked(actualizarSesion).mockImplementation(async () => ({
    respuesta: NextResponse.next(),
    autenticado: false,
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it.each([
  "/mcp",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/mcp",
])("TK-85: %s llega a la ruta sin requerir cookie web", async (ruta) => {
  const respuesta = await proxy(new NextRequest(`https://rrhh.example${ruta}`));
  expect(respuesta.headers.get("x-middleware-next")).toBe("1");
  expect(respuesta.headers.get("location")).toBeNull();
  expect(actualizarSesion).not.toHaveBeenCalled();
});

it.each(["/mcp/otra-ruta", "/oauth/consent?authorization_id=prueba", "/miperfil"])(
  "TK-85: %s conserva la barrera de sesión web",
  async (ruta) => {
    const respuesta = await proxy(new NextRequest(`https://rrhh.example${ruta}`));
    const destino = new URL(respuesta.headers.get("location")!);
    expect(destino.pathname).toBe("/login");
    expect(destino.searchParams.get("next")).toBe(ruta);
  },
);
