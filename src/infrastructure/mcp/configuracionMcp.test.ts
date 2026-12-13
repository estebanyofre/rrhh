import { describe, expect, it } from "vitest";
import {
  documentoMetadataProtegido,
  encabezadoDesafioBearer,
  resolverConfiguracionMcp,
} from "./configuracionMcp";

describe("resolverConfiguracionMcp (TK-85)", () => {
  it("deriva el emisor de NEXT_PUBLIC_SUPABASE_URL y la metadata del recurso único", () => {
    const configuracion = resolverConfiguracionMcp({
      MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp",
      NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co",
    });

    expect(configuracion).toEqual({
      urlPublica: "https://mcp.rrhh.local/mcp",
      emisorSupabase: "https://proyecto.supabase.co/auth/v1",
      urlMetadata: "https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp",
    });
    expect(documentoMetadataProtegido(configuracion!)).toEqual({
      resource: "https://mcp.rrhh.local/mcp",
      authorization_servers: ["https://proyecto.supabase.co/auth/v1"],
      bearer_methods_supported: ["header"],
    });
    expect(encabezadoDesafioBearer(configuracion!)).toBe(
      'Bearer resource_metadata="https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp"',
    );
  });

  it("acepta HTTP solo en loopback y canonicaliza la barra final", () => {
    expect(
      resolverConfiguracionMcp({
        MCP_PUBLIC_URL: "http://127.0.0.1:3000/mcp/",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321/",
      }),
    ).toEqual({
      urlPublica: "http://127.0.0.1:3000/mcp",
      emisorSupabase: "http://127.0.0.1:54321/auth/v1",
      urlMetadata: "http://127.0.0.1:3000/.well-known/oauth-protected-resource/mcp",
    });
    expect(
      resolverConfiguracionMcp({
        MCP_PUBLIC_URL: "http://localhost:3000/mcp",
        NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co/auth/v1/",
      })?.emisorSupabase,
    ).toBe("https://proyecto.supabase.co/auth/v1");
  });

  it("si falta la configuración explícita queda desactivado", () => {
    for (const ambiente of [
      {},
      { NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co" },
      { MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp" },
      { MCP_PUBLIC_URL: "", NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co" },
      { MCP_PUBLIC_URL: "   ", NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co" },
      { MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp", NEXT_PUBLIC_SUPABASE_URL: "" },
    ]) {
      expect(resolverConfiguracionMcp(ambiente)).toBeNull();
    }
  });

  it("rechaza URLs no canónicas o inseguras en cualquiera de las dos fuentes", () => {
    const valido = {
      MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp",
      NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co",
    };
    for (const ambiente of [
      { ...valido, MCP_PUBLIC_URL: "http://mcp.rrhh.local/mcp" },
      { ...valido, MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp?empresa=1" },
      { ...valido, MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp#fragmento" },
      { ...valido, MCP_PUBLIC_URL: "https://usuario@mcp.rrhh.local/mcp" },
      { ...valido, MCP_PUBLIC_URL: "https://mcp.rrhh.local/otro-recurso" },
      { ...valido, MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp/extra" },
      { ...valido, MCP_PUBLIC_URL: "https://mcp.rrhh.local/" },
      { ...valido, MCP_PUBLIC_URL: "no-es-url" },
      { ...valido, NEXT_PUBLIC_SUPABASE_URL: "http://proyecto.supabase.co" },
      { ...valido, NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co?x=1" },
      { ...valido, NEXT_PUBLIC_SUPABASE_URL: "no-es-url" },
    ]) {
      expect(resolverConfiguracionMcp(ambiente)).toBeNull();
    }
  });
});
