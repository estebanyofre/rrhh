import { NextResponse, type NextRequest } from "next/server";
import { crearClienteSesion } from "./clienteSesion";

export interface SesionActualizada {
  readonly respuesta: NextResponse;
  readonly autenticado: boolean;
}

/**
 * Renueva las cookies de la sesión y avisa si hay un usuario de Auth. No
 * sustituye la autorización de cada ruta: el layout y los casos de uso vuelven
 * a cargar el perfil y los permisos desde la base.
 */
export async function actualizarSesion(
  request: NextRequest,
  url: string,
  clavePublicable: string,
): Promise<SesionActualizada> {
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

  const { data } = await supabase.auth.getClaims();
  return { respuesta: response, autenticado: Boolean(data?.claims?.sub) };
}
