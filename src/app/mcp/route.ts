import { crearContenedor } from "@/lib/container";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** TK-85 · Transporte MCP del recurso único, solo lectura (ver `crearContenedor().mcp`). */
export async function POST(peticion: Request) {
  return crearContenedor().mcp.manejarPeticion(peticion);
}

export async function GET(peticion: Request) {
  return crearContenedor().mcp.manejarPeticion(peticion);
}
