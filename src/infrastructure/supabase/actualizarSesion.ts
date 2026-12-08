import { NextResponse, type NextRequest } from "next/server";
import { crearClienteSesion } from "./clienteSesion";

/** Renueva cookies por petición; no sustituye la autorización en cada ruta. */
export async function actualizarSesion(request: NextRequest, url: string, clavePublicable: string) {
  let response = NextResponse.next({ request });
  const supabase = crearClienteSesion(url, clavePublicable, {
    getAll: () => request.cookies.getAll(),
    setAll: (cookies, headers) => {
      cookies.forEach(({ name, value }) => request.cookies.set(name, value));
      const anterior = response;
      response = NextResponse.next({ request });
      anterior.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
      for (const name of ["cache-control", "expires", "pragma"]) {
        const value = anterior.headers.get(name);
        if (value !== null) response.headers.set(name, value);
      }
      cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
    },
  });
  await supabase.auth.getClaims();
  return response;
}
