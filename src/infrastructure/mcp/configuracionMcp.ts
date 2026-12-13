/**
 * Configuración explícita y única del transporte MCP (TK-85).
 *
 * Solo dos variables habilitan el endpoint: `MCP_PUBLIC_URL`, la URL pública
 * canónica del recurso único (https, o http únicamente en loopback para
 * desarrollo local), y `NEXT_PUBLIC_SUPABASE_URL`, del que se deriva el
 * emisor `<base>/auth/v1`. Sin ambas, o ante cualquier valor no canónico, el
 * transporte queda desactivado y no se expone endpoint ni metadata: las
 * rutas responden 404 (falla cerrada).
 *
 * `urlPublica` es a la vez el identificador del recurso protegido (RFC 9728)
 * y la audiencia canónica exacta que se exige a los JWT OAuth
 * (`VerificadorTokenOAuthMcp`); ningún dato de la petición (Host, Origin ni
 * claims) la elige.
 */
export interface ConfiguracionMcp {
  /** URL canónica del recurso único MCP y audiencia exacta de los tokens. */
  readonly urlPublica: string;
  /** Emisor Supabase derivado de `NEXT_PUBLIC_SUPABASE_URL` (`<base>/auth/v1`). */
  readonly emisorSupabase: string;
  /** Documento de metadata del recurso protegido (RFC 9728). */
  readonly urlMetadata: string;
}

type Ambiente = Readonly<Record<string, string | undefined>>;

function esHostLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

function esProtocoloConfiable(url: URL): boolean {
  return url.protocol === "https:" || (url.protocol === "http:" && esHostLoopback(url.hostname));
}

function parsearUrlCanonizable(valor: string | undefined): URL | null {
  if (typeof valor !== "string" || valor.length === 0 || valor.trim() !== valor) return null;
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return null;
  }
  if (
    !esProtocoloConfiable(url) ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    return null;
  }
  return url;
}

/** Resuelve la configuración del transporte; `null` significa desactivado. */
export function resolverConfiguracionMcp(ambiente: Ambiente): ConfiguracionMcp | null {
  const urlPublica = parsearUrlCanonizable(ambiente?.MCP_PUBLIC_URL);
  if (!urlPublica) return null;
  // El recurso único vive exactamente en `/mcp`; la barra final se canonicaliza.
  if (urlPublica.pathname.replace(/\/+$/, "") !== "/mcp") return null;

  const baseSupabase = parsearUrlCanonizable(ambiente?.NEXT_PUBLIC_SUPABASE_URL);
  if (!baseSupabase) return null;
  const rutaBase = baseSupabase.pathname.replace(/\/+$/, "");
  const rutaEmisor = rutaBase.endsWith("/auth/v1") ? rutaBase : `${rutaBase}/auth/v1`;

  const urlCanonico = `${urlPublica.origin}/mcp`;
  return {
    urlPublica: urlCanonico,
    emisorSupabase: `${baseSupabase.origin}${rutaEmisor}`,
    // RFC 9728 §3.1: `.well-known/oauth-protected-resource` insertado entre
    // el host y la ruta del recurso (`/mcp`).
    urlMetadata: `${urlPublica.origin}/.well-known/oauth-protected-resource/mcp`,
  };
}

/** Documento RFC 9728 del recurso único: sin cookies, solo Bearer por encabezado. */
export function documentoMetadataProtegido(configuracion: ConfiguracionMcp) {
  return {
    resource: configuracion.urlPublica,
    authorization_servers: [configuracion.emisorSupabase],
    bearer_methods_supported: ["header"],
  };
}

/** Challenge que descubre la metadata sin revelar el motivo del rechazo. */
export function encabezadoDesafioBearer(configuracion: ConfiguracionMcp): string {
  return `Bearer resource_metadata="${configuracion.urlMetadata}"`;
}
