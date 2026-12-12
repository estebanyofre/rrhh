import { cache } from "react";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { crearResolverSesion } from "@/application/shared/ResolverSesion";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { obtenerDb } from "@/infrastructure/persistence/drizzle/cliente";
import { VerificadorSesionSupabase } from "./VerificadorSesionSupabase";
import { obtenerClienteSesion } from "./clienteServidor";
import { leerEmpresaActivaDeCookie } from "@/lib/empresaActiva";

/**
 * Contexto de la petición actual. Se calcula una sola vez por petición: el
 * proxy renueva la sesión y esta función la verifica y carga permisos y
 * alcance desde PostgreSQL. Devuelve `null` si no hay sesión válida o si el
 * usuario está inactivo.
 */
export const obtenerContextoUsuario = cache(async (): Promise<ContextoUsuario | null> => {
  const supabase = await obtenerClienteSesion();
  if (!supabase) return null;

  return crearResolverSesion(
    new VerificadorSesionSupabase(supabase.auth),
    new DrizzleLectorContextoUsuario(obtenerDb()),
    leerEmpresaActivaDeCookie,
  )();
});
