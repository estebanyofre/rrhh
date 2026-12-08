import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";

/**
 * Crear por petición. El adaptador debe escribir las cookies y los encabezados
 * de caché recibidos en setAll en la misma respuesta HTTP.
 */
export function crearClienteSesion(url: string, clavePublicable: string, cookies: CookieMethodsServer) {
  return createServerClient(url, clavePublicable, { cookies });
}
