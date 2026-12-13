"use server";

import { redirect } from "next/navigation";
import {
  aprobarConsentimiento,
  esAuthorizationIdValido,
  PERMISO_PILOTO_CONSENTIMIENTO,
  rechazarConsentimiento,
  type ApiConsentimientoOAuth,
  type CodigoErrorConsentimiento,
} from "@/application/shared/FlujoConsentimientoOAuth";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { esUuid } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

/**
 * TK-85 · decisión del consentimiento OAuth (aprobar/rechazar).
 *
 * Del formulario solo se toma `authorization_id` (con forma estricta): el
 * cliente, el `redirect_uri` y la sesión web se recargan de Supabase Auth
 * vía el contenedor (`conexionesMcp`, `sesion.detalle()`), jamás de campos
 * ocultos. Antes de aprobar, la conexión propia se crea/reautoriza con
 * `crearContenedor().conexionesMcp.autorizarOAuth` —solo
 * `feriados:administrar`, sin escritura ni vencimiento—; si el approve
 * posterior falla, no se revoca nada (ver `FlujoConsentimientoOAuth`). El
 * destino final es el `redirect_url` oficial validado contra la base
 * registrada, o la vuelta a esta misma pantalla con un código de error de
 * una lista cerrada.
 *
 * La API de Supabase Auth llega por `conexionesMcp.consentimientoOAuth()`
 * (adaptador en infraestructura): ver la propuesta de cableado en
 * `ConsentimientoOAuthSupabase`.
 */

function rutaConsentimiento(
  authorizationId: string | null,
  error?: CodigoErrorConsentimiento | "deshabilitado",
): string {
  const parametros = new URLSearchParams();
  if (authorizationId) parametros.set("authorization_id", authorizationId);
  if (error) parametros.set("error", error);
  const query = parametros.toString();
  return query ? `/oauth/consent?${query}` : "/oauth/consent";
}

function volverConError(
  authorizationId: string | null,
  codigo: CodigoErrorConsentimiento | "deshabilitado",
): never {
  redirect(rutaConsentimiento(authorizationId, codigo));
}

interface Preparado {
  readonly actor: ContextoUsuario;
  readonly authorizationId: string;
  readonly api: ApiConsentimientoOAuth;
}

async function preparar(form: FormData): Promise<Preparado> {
  const crudo = form.get("authorization_id");
  const authorizationId = esAuthorizationIdValido(crudo) ? crudo : null;
  const destino = rutaConsentimiento(authorizationId);
  const contenedor = crearContenedor();

  if (!contenedor.conexionesMcp.configuracion()) {
    volverConError(authorizationId, "deshabilitado");
  }

  const actor = await contenedor.sesion.actual();
  if (!actor) redirect(`/login?next=${encodeURIComponent(destino)}`);
  if (!actor.sesionVerificada) {
    redirect(`/login/verificar?next=${encodeURIComponent(destino)}`);
  }
  if (actor.esSuperAdmin || actor.empresaId === null) {
    volverConError(authorizationId, "sin-empresa");
  }
  if (!actor.permisos.has(PERMISO_PILOTO_CONSENTIMIENTO)) {
    volverConError(authorizationId, "sin-permiso");
  }
  if (!authorizationId) {
    volverConError(null, "invalida");
  }

  const api = await contenedor.conexionesMcp.consentimientoOAuth();
  if (!api) volverConError(authorizationId, "generica");
  return { actor: actor!, authorizationId: authorizationId!, api: api! };
}

/**
 * `session_id` de los claims firmados de la sesión web, con el usuario de
 * los claims igual al actor; jamás del formulario.
 */
async function sesionWebDeClaims(actor: ContextoUsuario): Promise<string | null> {
  let detalle: Awaited<ReturnType<ReturnType<typeof crearContenedor>["sesion"]["detalle"]>>;
  try {
    detalle = await crearContenedor().sesion.detalle();
  } catch {
    return null;
  }
  if (
    !detalle || detalle.usuarioId !== actor.id ||
    typeof detalle.sessionId !== "string" || !esUuid(detalle.sessionId)
  ) {
    return null;
  }
  return detalle.sessionId;
}

export async function aprobarAutorizacion(form: FormData): Promise<void> {
  const { actor, authorizationId, api } = await preparar(form);

  const sesionWeb = await sesionWebDeClaims(actor);
  if (!sesionWeb) volverConError(authorizationId, "sesion-web");

  const resultado = await aprobarConsentimiento({
    actor,
    authorizationId,
    sesionWeb: sesionWeb!,
    api,
    gestor: crearContenedor().conexionesMcp,
  });
  if (resultado.tipo === "ERROR") volverConError(authorizationId, resultado.codigo);
  redirect(resultado.url);
}

export async function rechazarAutorizacion(form: FormData): Promise<void> {
  const { actor, authorizationId, api } = await preparar(form);

  const resultado = await rechazarConsentimiento({ actor, authorizationId, api });
  if (resultado.tipo === "ERROR") volverConError(authorizationId, resultado.codigo);
  redirect(resultado.url);
}
