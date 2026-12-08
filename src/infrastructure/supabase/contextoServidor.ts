import { cache } from "react";
import { cookies } from "next/headers";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { crearResolverSesion } from "@/application/shared/ResolverSesion";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { obtenerDb } from "@/infrastructure/persistence/drizzle/cliente";
import { crearClienteSesion } from "./clienteSesion";
import { VerificadorSesionSupabase } from "./VerificadorSesionSupabase";

/**
 * Contexto de la petición actual. Se calcula una sola vez por petición: el
 * proxy renueva la sesión y esta función la verifica y carga permisos y
 * alcance desde PostgreSQL. Devuelve `null` si no hay sesión válida.
 */
export const obtenerContextoUsuario = cache(async (): Promise<ContextoUsuario | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) return null;

  const almacen = await cookies();
  const supabase = crearClienteSesion(url, clave, {
    getAll: () => almacen.getAll(),
    setAll: (valores) => {
      try {
        for (const { name, value, options } of valores) almacen.set(name, value, options);
      } catch {
        // En un Server Component las cookies son de solo lectura.
        // El proxy ya renovó la sesión antes de renderizar.
      }
    },
  });

  return crearResolverSesion(
    new VerificadorSesionSupabase(supabase.auth),
    new DrizzleLectorContextoUsuario(obtenerDb()),
  )();
});
