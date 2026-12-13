import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPermiso } from "@/domain/identidad/Permiso";
import { esUuid } from "@/domain/shared/Ids";

/**
 * TK-85 · flujo de consentimiento OAuth del piloto MCP de solo lectura.
 *
 * Los detalles oficiales (cliente, `redirect_uri`, usuario y alcances) se
 * cargan siempre de Supabase Auth con la sesión del actor; nada de lo que
 * traiga el formulario decide cliente ni destino. Antes de aprobar se crea
 * o reautoriza la conexión OAuth propia vía la superficie del contenedor
 * —solo `feriados:administrar`, sin escritura y sin vencimiento (el JWT de
 * Supabase vence solo)— y recién después se llama a `approveAuthorization`.
 *
 * Decisión ante un approve fallido: NO se revoca la conexión. La conexión
 * recién creada todavía no tiene token utilizable (el resolver exige la
 * sesión OAuth exacta, que solo nace del intercambio del código), y revocar
 * por `client_id` podría tumbar una conexión previa válida del mismo
 * cliente por un error transitorio de Auth. Ante el fallo se devuelve un
 * error reintentable y la pantalla lo dice.
 *
 * El redirect de vuelta solo se acepta contra la base oficial exacta
 * (origen y ruta de `redirect_uri`) o, en el caso ya consentido sin base
 * disponible, como URL absoluta https/loopback sin credenciales. Nada de
 * lo que venga de Auth o del formulario se registra.
 */

export const PERMISO_PILOTO_CONSENTIMIENTO: CodigoPermiso = "feriados:administrar";

export interface ClienteAutorizacionOAuth {
  readonly id: string;
  readonly name: string;
  readonly uri: string;
  readonly logo_uri: string;
}

export interface DetallesAutorizacionOAuth {
  readonly authorization_id: string;
  readonly redirect_uri: string;
  readonly client: ClienteAutorizacionOAuth;
  readonly user: { readonly id: string; readonly email: string };
  readonly scope: string;
}

interface RespuestaOAuth<T> {
  readonly data: T | null;
  readonly error: unknown;
}

export interface ApiConsentimientoOAuth {
  getAuthorizationDetails(
    authorizationId: string,
  ): Promise<RespuestaOAuth<DetallesAutorizacionOAuth | { readonly redirect_url: string }>>;
  approveAuthorization(
    authorizationId: string,
    options?: { readonly skipBrowserRedirect?: boolean },
  ): Promise<RespuestaOAuth<{ readonly redirect_url: string }>>;
  denyAuthorization(
    authorizationId: string,
    options?: { readonly skipBrowserRedirect?: boolean },
  ): Promise<RespuestaOAuth<{ readonly redirect_url: string }>>;
}

export interface DatosConexionOAuthPiloto {
  readonly nombre: string;
  readonly integracion: string;
  readonly permisos: readonly [CodigoPermiso];
  readonly escritura: false;
  readonly expiraEn: null;
}

export interface GestorConexionOAuthPropia {
  autorizarOAuth(
    actor: ContextoUsuario,
    sesionWeb: string,
    clientId: string,
    datos: DatosConexionOAuthPiloto,
  ): Promise<string>;
}

export type CodigoErrorConsentimiento =
  | "invalida"
  | "generica"
  | "sesion-web"
  | "permisos"
  | "sin-permiso"
  | "sin-empresa"
  | "aprobacion";

export type ResultadoCargaConsentimiento =
  | { readonly tipo: "DETALLES"; readonly detalles: DetallesAutorizacionOAuth }
  | { readonly tipo: "REDIRECCION"; readonly url: string }
  | { readonly tipo: "ERROR"; readonly codigo: CodigoErrorConsentimiento };

export type ResultadoDecisionConsentimiento =
  | { readonly tipo: "REDIRECCION"; readonly url: string }
  | { readonly tipo: "ERROR"; readonly codigo: CodigoErrorConsentimiento };

const LONGITUD_MAXIMA_URL = 2_048;
const LONGITUD_MAXIMA_CLIENT_ID = 1_024;
const LONGITUD_MAXIMA_NOMBRES = 120;
const MAX_ALCANCES_VISIBLES = 20;

function esHostLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

function esProtocoloConfiable(url: URL): boolean {
  return url.protocol === "https:" || (url.protocol === "http:" && esHostLoopback(url.hostname));
}

/**
 * Identificador de autorización apto para viajar en el path de la API de
 * Auth (`/oauth/authorizations/<id>`): un conjunto cerrado sin `/`, `.` ni
 * controles, así un valor adversario no puede torcer la ruta ni apuntar a
 * otro endpoint con la sesión del usuario.
 */
export function esAuthorizationIdValido(valor: unknown): valor is string {
  return typeof valor === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(valor);
}

function esClientIdValido(valor: unknown): valor is string {
  return (
    typeof valor === "string" &&
    valor.length > 0 &&
    valor.length <= LONGITUD_MAXIMA_CLIENT_ID &&
    valor.trim() === valor &&
    !/[\s\u0000-\u001f\u007f-\u009f]/u.test(valor)
  );
}

function parsearUrlAbsoluta(valor: unknown): URL | null {
  if (typeof valor !== "string" || valor.length === 0 || valor.length > LONGITUD_MAXIMA_URL) return null;
  if (valor.trim() !== valor || /[\u0000-\u001f\u007f-\u009f]/u.test(valor)) return null;
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return null;
  }
  if (!esProtocoloConfiable(url) || url.username !== "" || url.password !== "") return null;
  return url;
}

/** Base oficial (`redirect_uri` sin query): solo vale tal cual, sin `?` ni `#`. */
export function validarUriBaseRedirect(valor: unknown): string | null {
  const url = parsearUrlAbsoluta(valor);
  if (!url || url.search !== "" || url.hash !== "") return null;
  return url.toString();
}

/** URL completa de vuelta: misma base exacta que la oficial, con su query. */
export function validarRedirectContraBase(valor: unknown, base: string): string | null {
  const destino = parsearUrlAbsoluta(valor);
  const oficial = parsearUrlAbsoluta(base);
  if (!destino || !oficial || oficial.search !== "" || oficial.hash !== "") return null;
  if (destino.origin !== oficial.origin || destino.pathname !== oficial.pathname) return null;
  return destino.toString();
}

/**
 * Redirect sin base disponible (consentimiento previo): el emisor es Auth
 * y la URL es absoluta https/loopback sin credenciales. Sin esta validación
 * mínima, cualquier respuesta inesperada podría convertirse en un redirect
 * abierto.
 */
export function validarRedirectSinBase(valor: unknown): string | null {
  const url = parsearUrlAbsoluta(valor);
  return url ? url.toString() : null;
}

function textoAcotado(valor: unknown, maximo = LONGITUD_MAXIMA_NOMBRES): string {
  if (typeof valor !== "string") return "";
  return valor
    .replace(/[\u0000-\u001f\u007f-\u009f]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, maximo)
    .trim();
}

/** Nombre visible e integración derivados del cliente oficial, acotados. */
export function datosConexionDesdeCliente(cliente: ClienteAutorizacionOAuth): DatosConexionOAuthPiloto {
  const nombre = textoAcotado(cliente.name) || "Aplicación externa";
  let integracion = nombre;
  const uri = parsearUrlAbsoluta(cliente.uri);
  if (uri) {
    const host = uri.hostname.replace(/^\[(.*)\]$/, "$1");
    const acotado = textoAcotado(host);
    if (acotado) integracion = acotado;
  }
  return {
    nombre,
    integracion,
    permisos: [PERMISO_PILOTO_CONSENTIMIENTO],
    escritura: false,
    expiraEn: null,
  };
}

/** Alcances OAuth solicitados, saneados solo para mostrarlos en pantalla. */
export function alcancesVisibles(scope: string): string[] {
  if (typeof scope !== "string") return [];
  return scope
    .split(/\s+/u)
    .filter((token) => token.length >= 1 && token.length <= 256 && /^[!-~]+$/u.test(token))
    .slice(0, MAX_ALCANCES_VISIBLES);
}

/** Permiso y empresa exacta antes que cualquier dato (RN-AUT-03). */
function puerta(actor: ContextoUsuario): CodigoErrorConsentimiento | null {
  if (!actor.sesionVerificada) return "sesion-web";
  if (actor.esSuperAdmin || actor.empresaId === null || actor.perfil === null) return "sin-empresa";
  if (!actor.permisos.has(PERMISO_PILOTO_CONSENTIMIENTO)) return "sin-permiso";
  return null;
}

function errorDeConexion(error: unknown): CodigoErrorConsentimiento {
  if (error instanceof DomainError) {
    if (error.codigo === "MCP-SESION-NO-VERIFICADA" || error.codigo === "AUT-SESION-PENDIENTE") {
      return "sesion-web";
    }
    if (error.codigo === "MCP-PERMISOS-INVALIDOS") return "permisos";
    if (error.codigo === "AUT-SIN-PERMISO") return "sin-permiso";
    if (error.codigo === "AUT-SIN-EMPRESA" || error.codigo === "AUT-FUERA-DE-ALCANCE") return "sin-empresa";
  }
  return "generica";
}

function detallesValidos(
  datos: DetallesAutorizacionOAuth,
  actor: ContextoUsuario,
  authorizationId: string,
): boolean {
  return (
    datos.authorization_id === authorizationId &&
    typeof datos.user?.id === "string" &&
    datos.user.id === actor.id &&
    typeof datos.user.email === "string" &&
    esClientIdValido(datos.client?.id) &&
    typeof datos.client.name === "string" &&
    typeof datos.client.uri === "string" &&
    typeof datos.scope === "string" &&
    validarUriBaseRedirect(datos.redirect_uri) !== null
  );
}

async function obtenerRespuesta(
  actor: ContextoUsuario,
  authorizationId: unknown,
  api: ApiConsentimientoOAuth,
  alYaConsentido: "REDIRECCIONAR" | "ERROR",
): Promise<ResultadoCargaConsentimiento> {
  const puertaError = puerta(actor);
  if (puertaError) return { tipo: "ERROR", codigo: puertaError };
  if (!esAuthorizationIdValido(authorizationId)) return { tipo: "ERROR", codigo: "invalida" };

  let respuesta: Awaited<ReturnType<ApiConsentimientoOAuth["getAuthorizationDetails"]>>;
  try {
    respuesta = await api.getAuthorizationDetails(authorizationId);
  } catch {
    return { tipo: "ERROR", codigo: "generica" };
  }
  if (!respuesta || respuesta.error || !respuesta.data) return { tipo: "ERROR", codigo: "generica" };

  if (!("authorization_id" in respuesta.data)) {
    // Consentimiento previo en Auth: aprobar puede seguir el redirect
    // oficial validado; rechazar jamás devuelve un código ya emitido.
    if (alYaConsentido === "ERROR") return { tipo: "ERROR", codigo: "generica" };
    const url = validarRedirectSinBase(respuesta.data.redirect_url);
    return url ? { tipo: "REDIRECCION", url } : { tipo: "ERROR", codigo: "generica" };
  }

  if (!detallesValidos(respuesta.data, actor, authorizationId)) {
    return { tipo: "ERROR", codigo: "generica" };
  }
  return { tipo: "DETALLES", detalles: respuesta.data };
}

export function cargarDetallesConsentimiento(entradas: {
  readonly actor: ContextoUsuario;
  readonly authorizationId: unknown;
  readonly api: ApiConsentimientoOAuth;
}): Promise<ResultadoCargaConsentimiento> {
  return obtenerRespuesta(entradas.actor, entradas.authorizationId, entradas.api, "REDIRECCIONAR");
}

export async function aprobarConsentimiento(entradas: {
  readonly actor: ContextoUsuario;
  readonly authorizationId: unknown;
  readonly sesionWeb: unknown;
  readonly api: ApiConsentimientoOAuth;
  readonly gestor: GestorConexionOAuthPropia;
}): Promise<ResultadoDecisionConsentimiento> {
  const puertaError = puerta(entradas.actor);
  if (puertaError) return { tipo: "ERROR", codigo: puertaError };
  if (typeof entradas.sesionWeb !== "string" || !esUuid(entradas.sesionWeb)) {
    return { tipo: "ERROR", codigo: "sesion-web" };
  }
  const carga = await obtenerRespuesta(entradas.actor, entradas.authorizationId, entradas.api, "REDIRECCIONAR");
  if (carga.tipo === "ERROR") return carga;
  // Ya consentido en Auth: no hay client_id oficial para crear la conexión
  // propia acá, y el resolver MCP igual exige conexión y evidencia vigentes.
  if (carga.tipo === "REDIRECCION") return carga;

  const { authorizationId } = entradas as { authorizationId: string };
  const detalles = carga.detalles;

  try {
    await entradas.gestor.autorizarOAuth(
      entradas.actor,
      entradas.sesionWeb,
      detalles.client.id,
      datosConexionDesdeCliente(detalles.client),
    );
  } catch (error) {
    return { tipo: "ERROR", codigo: errorDeConexion(error) };
  }

  let respuesta: Awaited<ReturnType<ApiConsentimientoOAuth["approveAuthorization"]>>;
  try {
    respuesta = await entradas.api.approveAuthorization(authorizationId, { skipBrowserRedirect: true });
  } catch {
    // Sin revocación compensatoria: ver la cabecera del módulo.
    return { tipo: "ERROR", codigo: "aprobacion" };
  }
  if (!respuesta || respuesta.error || !respuesta.data?.redirect_url) {
    return { tipo: "ERROR", codigo: "aprobacion" };
  }
  const url = validarRedirectContraBase(respuesta.data.redirect_url, detalles.redirect_uri);
  return url ? { tipo: "REDIRECCION", url } : { tipo: "ERROR", codigo: "aprobacion" };
}

export async function rechazarConsentimiento(entradas: {
  readonly actor: ContextoUsuario;
  readonly authorizationId: unknown;
  readonly api: ApiConsentimientoOAuth;
}): Promise<ResultadoDecisionConsentimiento> {
  const carga = await obtenerRespuesta(entradas.actor, entradas.authorizationId, entradas.api, "ERROR");
  if (carga.tipo === "ERROR") return carga;
  if (carga.tipo === "REDIRECCION") return { tipo: "ERROR", codigo: "generica" };

  const { authorizationId } = entradas as { authorizationId: string };
  let respuesta: Awaited<ReturnType<ApiConsentimientoOAuth["denyAuthorization"]>>;
  try {
    respuesta = await entradas.api.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
  } catch {
    return { tipo: "ERROR", codigo: "generica" };
  }
  if (!respuesta || respuesta.error || !respuesta.data?.redirect_url) {
    return { tipo: "ERROR", codigo: "generica" };
  }
  const url = validarRedirectContraBase(respuesta.data.redirect_url, carga.detalles.redirect_uri);
  return url ? { tipo: "REDIRECCION", url } : { tipo: "ERROR", codigo: "generica" };
}
