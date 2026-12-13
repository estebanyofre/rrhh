import { createRemoteJWKSet, jwtVerify, type RemoteJWKSet } from "jose";
import { esUuid, uuidDe, type UsuarioId } from "@/domain/shared/Ids";

/**
 * Verificador del token OAuth del recurso MCP único (TK-85).
 *
 * No usa `getClaims` de `@supabase/supabase-js`: en la versión instalada sus
 * opciones solo admiten `keys`/`jwks`/`allowExpired`, sin fijar emisor,
 * audiencia ni algoritmos. Por eso la verificación se hace con `jose`
 * (versión exacta en `package.json`), fijando emisor, audiencia y
 * `ES256`/`RS256`. El JWKS confiable se deriva únicamente del emisor
 * Supabase de configuración (`<emisor>/.well-known/jwks.json`); ningún dato
 * del token ni del `Host` de la petición elige claves o audiencia.
 *
 * El token crudo nunca se almacena ni se registra: ante cualquier fallo se
 * devuelve `null` y, si verifica, solo se exponen los claims mínimos que la
 * etapa siguiente necesita (`usuarioId`, `clientId` y `sessionId` para el
 * chequeo de revocación de la conexión OAuth propia).
 */
export interface ConfiguracionVerificadorTokenOAuthMcp {
  /** Emisor Supabase confiable, terminado en `/auth/v1` (p. ej. `https://<ref>.supabase.co/auth/v1`). */
  readonly emisorSupabase: string;
  /** Audiencia canónica fija del recurso único MCP, como URL exacta configurada. */
  readonly audienciaCanonico: string;
  /** Reloj inyectable para pruebas; por defecto, la fecha actual en cada verificación. */
  readonly obtenerFechaActual?: () => Date;
  /** Tolerancia de reloj en segundos para `exp`/`nbf`; por defecto, 0. */
  readonly toleranciaRelojSegundos?: number;
}

export interface TokenOAuthMcpVerificado {
  readonly usuarioId: UsuarioId;
  readonly clientId: string;
  /** UUID de sesión del token, para el futuro chequeo de revocación OAuth propio. */
  readonly sessionId: string;
}

const ALGORITMOS_ASIMETRICOS = ["ES256", "RS256"] as const;
const LONGITUD_MAXIMA_TOKEN = 16_384;
const LONGITUD_MAXIMA_CLIENT_ID = 1_024;
const TOLERANCIA_MAXIMA_SEGUNDOS = 60;
const MENSAJE_CONFIG_INVALIDA =
  "La configuración del verificador de token OAuth MCP es inválida.";

function esHostLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

function esProtocoloConfiable(url: URL): boolean {
  return url.protocol === "https:" || (url.protocol === "http:" && esHostLoopback(url.hostname));
}

function textoSinEspaciosExtremos(valor: unknown): valor is string {
  return typeof valor === "string" && valor.length > 0 && valor.trim() === valor;
}

/** Normaliza el emisor (sin barra final) y exige la ruta de Supabase Auth. */
function normalizarEmisorSupabase(valor: string): string {
  if (!textoSinEspaciosExtremos(valor)) throw new Error(MENSAJE_CONFIG_INVALIDA);
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new Error(MENSAJE_CONFIG_INVALIDA);
  }
  const ruta = url.pathname.replace(/\/+$/, "");
  if (
    !esProtocoloConfiable(url) ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== "" ||
    !ruta.endsWith("/auth/v1")
  ) {
    throw new Error(MENSAJE_CONFIG_INVALIDA);
  }
  return `${url.origin}${ruta}`;
}

/** La audiencia se conserva textual: la comparación con el claim es exacta. */
function validarAudienciaCanonico(valor: string): string {
  if (!textoSinEspaciosExtremos(valor)) throw new Error(MENSAJE_CONFIG_INVALIDA);
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new Error(MENSAJE_CONFIG_INVALIDA);
  }
  if (!esProtocoloConfiable(url) || url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    throw new Error(MENSAJE_CONFIG_INVALIDA);
  }
  return valor;
}

function esClientIdValido(valor: string): boolean {
  return (
    valor.length <= LONGITUD_MAXIMA_CLIENT_ID &&
    valor.trim() === valor &&
    !/[\s\u0000-\u001f\u007f-\u009f]/u.test(valor)
  );
}

export class VerificadorTokenOAuthMcp {
  private readonly emisorSupabase: string;
  private readonly audienciaCanonico: string;
  private readonly obtenerFechaActual: () => Date;
  private readonly toleranciaRelojSegundos: number;
  private readonly jwks: RemoteJWKSet;

  constructor(configuracion: ConfiguracionVerificadorTokenOAuthMcp) {
    if (!configuracion || typeof configuracion !== "object") {
      throw new Error(MENSAJE_CONFIG_INVALIDA);
    }
    const tolerancia = configuracion.toleranciaRelojSegundos ?? 0;
    const obtenerFechaActual = configuracion.obtenerFechaActual ?? (() => new Date());
    if (
      !Number.isFinite(tolerancia) ||
      tolerancia < 0 ||
      tolerancia > TOLERANCIA_MAXIMA_SEGUNDOS ||
      typeof obtenerFechaActual !== "function"
    ) {
      throw new Error(MENSAJE_CONFIG_INVALIDA);
    }
    this.emisorSupabase = normalizarEmisorSupabase(configuracion.emisorSupabase);
    this.audienciaCanonico = validarAudienciaCanonico(configuracion.audienciaCanonico);
    this.obtenerFechaActual = obtenerFechaActual;
    this.toleranciaRelojSegundos = tolerancia;
    // El JWKS solo puede salir del emisor Supabase confiable de configuración.
    this.jwks = createRemoteJWKSet(new URL(`${this.emisorSupabase}/.well-known/jwks.json`), {
      timeoutDuration: 5_000,
    });
  }

  /**
   * Verifica firma, algoritmo, emisor, expiración y los claims mínimos.
   * Devuelve `null` ante cualquier token inválido o JWKS no disponible
   * (falla cerrado), sin distinguir motivos ni registrar el token.
   */
  async verificar(token: unknown): Promise<TokenOAuthMcpVerificado | null> {
    try {
      if (
        typeof token !== "string" ||
        token.length === 0 ||
        token.length > LONGITUD_MAXIMA_TOKEN ||
        token.trim() !== token ||
        /\s/.test(token)
      ) {
        return null;
      }
      const fechaActual = this.obtenerFechaActual();
      if (!(fechaActual instanceof Date) || !Number.isFinite(fechaActual.getTime())) {
        return null;
      }
      const { payload } = await jwtVerify(token, this.jwks, {
        algorithms: [...ALGORITMOS_ASIMETRICOS],
        issuer: this.emisorSupabase,
        audience: this.audienciaCanonico,
        clockTolerance: this.toleranciaRelojSegundos,
        currentDate: fechaActual,
        requiredClaims: ["exp", "iss", "aud", "sub"],
      });
      // Exacta y exclusiva: `jwtVerify` acepta un arreglo que contiene la
      // audiencia; acá solo pasa el valor único idéntico al configurado.
      if (payload.aud !== this.audienciaCanonico) return null;
      if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) return null;

      const sub = payload.sub;
      if (typeof sub !== "string" || !esUuid(sub)) return null;

      const clientId = payload.client_id;
      if (typeof clientId !== "string" || clientId.length === 0 || !esClientIdValido(clientId)) {
        return null;
      }

      const sessionId = payload.session_id;
      if (typeof sessionId !== "string" || !esUuid(sessionId)) return null;

      return { usuarioId: uuidDe<"Usuario">(sub), clientId, sessionId };
    } catch {
      return null;
    }
  }
}
