import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as metadataBase, } from "@/app/.well-known/oauth-protected-resource/route";
import { GET as metadataRecurso } from "@/app/.well-known/oauth-protected-resource/mcp/route";
import { POST } from "./route";

const AMBIENTE_VALIDO = {
  MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp",
  NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co",
} as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("rutas MCP (TK-85)", () => {
  it("sin MCP_PUBLIC_URL el endpoint /mcp no se expone: 404", async () => {
    vi.stubEnv("MCP_PUBLIC_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", AMBIENTE_VALIDO.NEXT_PUBLIC_SUPABASE_URL);

    const respuesta = await POST(
      new Request(AMBIENTE_VALIDO.MCP_PUBLIC_URL, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
      }),
    );
    expect(respuesta.status).toBe(404);
  });

  it("la metadata well-known responde en ambas rutas solo con la configuración válida", async () => {
    vi.stubEnv("MCP_PUBLIC_URL", AMBIENTE_VALIDO.MCP_PUBLIC_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", AMBIENTE_VALIDO.NEXT_PUBLIC_SUPABASE_URL);

    const esperado = {
      resource: AMBIENTE_VALIDO.MCP_PUBLIC_URL,
      authorization_servers: ["https://proyecto.supabase.co/auth/v1"],
      bearer_methods_supported: ["header"],
    };
    for (const [ruta, manejar] of [
      ["https://mcp.rrhh.local/.well-known/oauth-protected-resource", metadataBase],
      ["https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp", metadataRecurso],
    ] as const) {
      const respuesta = await manejar(new Request(ruta));
      expect(respuesta.status).toBe(200);
      await expect(respuesta.json()).resolves.toEqual(esperado);
    }
  });

  it("desactivada la configuración, la metadata well-known tampoco se expone", async () => {
    vi.stubEnv("MCP_PUBLIC_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", AMBIENTE_VALIDO.NEXT_PUBLIC_SUPABASE_URL);

    const respuesta = await metadataRecurso(
      new Request("https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp"),
    );
    expect(respuesta.status).toBe(404);
  });
});
