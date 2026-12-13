import { crearContenedor } from "@/lib/container";

export const dynamic = "force-dynamic";

/** TK-85 · Metadata RFC 9728 del recurso MCP único (sin credencial). */
export async function GET(peticion: Request) {
  return crearContenedor().mcp.manejarMetadata(peticion);
}
