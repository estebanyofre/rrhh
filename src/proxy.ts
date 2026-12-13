import { NextResponse, type NextRequest } from "next/server";
import { actualizarSesion } from "@/infrastructure/supabase/actualizarSesion";
import { requestIdDeEncabezados } from "@/infrastructure/logging/requestId";

function esPublica(pathname: string) {
  return pathname === "/login" || pathname === "/auth/aceptar" || pathname === "/auth/recuperar";
}

function redirigir(destino: URL, desde: NextResponse, requestId: string) {
  const redireccion = NextResponse.redirect(destino);
  for (const cookie of desde.cookies.getAll()) redireccion.cookies.set(cookie);
  for (const nombre of ["cache-control", "expires", "pragma"]) {
    const valor = desde.headers.get(nombre);
    if (valor !== null) redireccion.headers.set(nombre, valor);
  }
  redireccion.headers.set("x-request-id", requestId);
  return redireccion;
}

/**
 * Primera barrera: renueva la sesión y manda a `/login` si no hay usuario de
 * Auth. La autorización real (perfil activo, permisos y alcance) se hace en el
 * layout y en cada caso de uso. TK-56: la sesión pendiente del doble factor
 * tampoco se corta acá a propósito (ADR 0019): sin consultar la base no se
 * sabe si el usuario tiene factor, recordó el dispositivo o ya registró la
 * sesión; el bloqueo vive en los layouts y en los casos de uso (RN-AUT-22).
 */
export async function proxy(request: NextRequest) {
  const requestId = requestIdDeEncabezados(request.headers);
  try {
    request.headers.set("x-request-id", requestId);
  } catch {
    // El identificador igual sale en la respuesta; el log usa el de la respuesta si el reenvío no prospera.
  }
  const { pathname, search } = request.nextUrl;
  // Estas rutas tienen su propia barrera Bearer y no usan sesiones de navegador.
  if (pathname === "/mcp" || pathname === "/.well-known/oauth-protected-resource" ||
    pathname === "/.well-known/oauth-protected-resource/mcp") {
    return NextResponse.next({ headers: { "x-request-id": requestId } });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) {
    return new NextResponse("Autenticación no configurada", {
      status: 503,
      headers: { "Cache-Control": "no-store", "x-request-id": requestId },
    });
  }

  const { respuesta, autenticado } = await actualizarSesion(request, url, clave);
  respuesta.headers.set("x-request-id", requestId);
  if (autenticado || esPublica(pathname)) return respuesta;

  const destino = request.nextUrl.clone();
  destino.pathname = "/login";
  destino.search = "";
  destino.searchParams.set("next", `${pathname}${search}`);
  return redirigir(destino, respuesta, requestId);
}

// Todo lo que no sea un recurso estático pasa por acá, incluidas las acciones.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
