import { cache } from "react";
import { cookies } from "next/headers";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { crearResolverSesion } from "@/application/shared/ResolverSesion";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DrizzleRegistroDobleFactor } from "@/infrastructure/persistence/drizzle/DrizzleRegistroDobleFactor";
import { obtenerDb } from "@/infrastructure/persistence/drizzle/cliente";
import { NOMBRE_COOKIE_DISPOSITIVO } from "@/application/shared/DobleFactor";
import { sha256Hex } from "@/infrastructure/seguridad/dispositivo";
import { VerificadorSesionSupabase } from "./VerificadorSesionSupabase";
import { obtenerClienteSesion } from "./clienteServidor";
import { leerEmpresaActivaDeCookie } from "@/lib/empresaActiva";
import { esUuid } from "@/domain/shared/Ids";

/**
 * Contexto de la petición actual. Se calcula una sola vez por petición: el
 * proxy renueva la sesión y esta función la verifica y carga permisos y
 * alcance desde PostgreSQL. Devuelve `null` si no hay sesión válida o si el
 * usuario está inactivo.
 *
 * TK-56 (RN-AUT-22): el nivel de la sesión (`aal` y `session_id`) sale de
 * los claims firmados y el estado del doble factor de la misma consulta de
 * contexto. Si la sesión quedó pendiente y este dispositivo está recordado
 * y vigente, se valida el dispositivo y se registra la sesión, sin pedir el
 * código (UC-66 con dispositivo recordado).
 */
export const obtenerContextoUsuario = cache(async (): Promise<ContextoUsuario | null> => {
  const supabase = await obtenerClienteSesion();
  if (!supabase) return null;

  let sessionId: string | null = null;
  const usuario = await crearResolverSesion(
    new VerificadorSesionSupabase(supabase.auth),
    new DrizzleLectorContextoUsuario(obtenerDb()),
    leerEmpresaActivaDeCookie,
    async () => {
      const { data, error } = await supabase.auth.getClaims();
      const claims = data?.claims;
      if (error || !claims) return null;
      sessionId = claims.session_id && esUuid(claims.session_id) ? claims.session_id : null;
      return { sessionId, esAal2: claims.aal === "aal2" };
    },
  )();
  if (!usuario || usuario.sesionVerificada) return usuario;

  const token = (await cookies()).get(NOMBRE_COOKIE_DISPOSITIVO)?.value;
  if (!token || !sessionId) return usuario;
  const registro = new DrizzleRegistroDobleFactor(obtenerDb());
  if (!(await registro.validarDispositivo(usuario.id, sha256Hex(token)))) return usuario;
  await registro.registrarSesionVerificada(usuario.id, sessionId, "dispositivo");
  return { ...usuario, sesionVerificada: true };
});
