import type {
  ApiConsentimientoOAuth,
  DetallesAutorizacionOAuth,
} from "@/application/shared/FlujoConsentimientoOAuth";

/**
 * TK-85 · adaptador de infraestructura del consentimiento OAuth: envuelve
 * `supabase.auth.oauth.*` (con la sesión web de la petición) tras la
 * interfaz de aplicación, sin registrar tokens ni detalles de Auth.
 *
 * Cableado propuesto en el contenedor (no aplicado acá): en `conexionesMcp`,
 * `consentimientoOAuth` crea este adaptador con `supabase.auth.oauth` del
 * cliente de sesión de la petición, o `null` si no hay sesión.
 */

interface RespuestaOAuth<T> {
  readonly data: T | null;
  readonly error: unknown;
}

interface RedirectOAuth {
  readonly redirect_url: string;
}

/** Forma mínima de `auth.oauth` que este adaptador necesita. */
export interface AuthOAuthMinimo {
  getAuthorizationDetails(
    authorizationId: string,
  ): Promise<RespuestaOAuth<DetallesAutorizacionOAuth | RedirectOAuth>>;
  approveAuthorization(
    authorizationId: string,
    options?: { readonly skipBrowserRedirect?: boolean },
  ): Promise<RespuestaOAuth<RedirectOAuth>>;
  denyAuthorization(
    authorizationId: string,
    options?: { readonly skipBrowserRedirect?: boolean },
  ): Promise<RespuestaOAuth<RedirectOAuth>>;
}

export class ConsentimientoOAuthSupabase implements ApiConsentimientoOAuth {
  constructor(private readonly oauth: AuthOAuthMinimo) {}

  async getAuthorizationDetails(authorizationId: string) {
    try {
      return await this.oauth.getAuthorizationDetails(authorizationId);
    } catch (error) {
      return { data: null, error };
    }
  }

  async approveAuthorization(
    authorizationId: string,
    options?: { readonly skipBrowserRedirect?: boolean },
  ) {
    try {
      return await this.oauth.approveAuthorization(authorizationId, options);
    } catch (error) {
      return { data: null, error };
    }
  }

  async denyAuthorization(
    authorizationId: string,
    options?: { readonly skipBrowserRedirect?: boolean },
  ) {
    try {
      return await this.oauth.denyAuthorization(authorizationId, options);
    } catch (error) {
      return { data: null, error };
    }
  }
}

export function crearConsentimientoOAuthSupabase(oauth: AuthOAuthMinimo): ConsentimientoOAuthSupabase {
  return new ConsentimientoOAuthSupabase(oauth);
}
