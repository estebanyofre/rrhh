import { NextResponse, type NextRequest } from "next/server";
import { actualizarSesion } from "@/infrastructure/supabase/actualizarSesion";

function esPublica(pathname: string) {
  return pathname === "/login" || pathname === "/auth/aceptar";
}

function redirigir(destino: URL, desde: NextResponse) {
  const redireccion = NextResponse.redirect(destino);
  for (const cookie of desde.cookies.getAll()) redireccion.cookies.set(cookie);
  for (const nombre of ["cache-control", "expires", "pragma"]) {
    const valor = desde.headers.get(nombre);
    if (valor !== null) redireccion.headers.set(nombre, valor);
  }
  return redireccion;
}

/**
 * Primera barrera: renueva la sesión y manda a `/login` si no hay usuario de
 * Auth. La autorización real (perfil activo, permisos y alcance) se hace en el
 * layout y en cada caso de uso.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) {
    return new NextResponse("Autenticación no configurada", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const { respuesta, autenticado } = await actualizarSesion(request, url, clave);
  const { pathname, search } = request.nextUrl;
  if (autenticado || esPublica(pathname)) return respuesta;

  const destino = request.nextUrl.clone();
  destino.pathname = "/login";
  destino.search = "";
  destino.searchParams.set("next", `${pathname}${search}`);
  return redirigir(destino, respuesta);
}

// Todo lo que no sea un recurso estático pasa por acá, incluidas las acciones.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
