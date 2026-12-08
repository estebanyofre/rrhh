import { NextResponse, type NextRequest } from "next/server";
import { actualizarSesion } from "@/infrastructure/supabase/actualizarSesion";

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) {
    return new NextResponse("Autenticación no configurada", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return actualizarSesion(request, url, clave);
}

// Las demás rutas se incorporarán al implementar su protección.
export const config = { matcher: ["/administracion/:path*"] };
