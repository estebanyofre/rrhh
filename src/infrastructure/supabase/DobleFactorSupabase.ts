import type {
  DetalleSesionDobleFactor,
  DobleFactor,
  FactorDobleFactor,
  InscripcionDobleFactor,
} from "@/application/shared/DobleFactor";
import { esUuid, uuidDe, type UsuarioId } from "@/domain/shared/Ids";

/**
 * Adaptador del doble factor sobre Supabase Auth (TK-56, ADR 0019).
 * Con la sesión de la persona: `auth.mfa.enroll/challengeAndVerify/
 * listFactors/unenroll` y los claims firmados (`getClaims`) para el nivel
 * de la sesión. Con la clave de administración, solo para desenrolar un
 * factor cuando el proveedor exige `aal2` (sesión verificada por respaldo o
 * dispositivo) y para restablecer el factor de otra persona
 * (`auth.admin.mfa.listFactors/deleteFactor`).
 */

interface FactorMinimo {
  id: string;
  factor_type?: string;
  status?: string;
}

export interface AuthMfaSupabase {
  mfa: {
    enroll(parametros: { factorType: "totp"; friendlyName?: string }): Promise<{
      data: { id: string; totp: { qr_code: string; secret: string; uri: string } } | null;
      error: unknown;
    }>;
    challengeAndVerify(parametros: { factorId: string; code: string }): Promise<{ data: unknown; error: unknown }>;
    listFactors(): Promise<{ data: { all: FactorMinimo[] } | null; error: unknown }>;
    unenroll(parametros: { factorId: string }): Promise<{ data: unknown; error: unknown }>;
  };
  getUser(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  getClaims(): Promise<{
    data: { claims: { sub: string; aal?: string; session_id?: string } } | null;
    error: unknown;
  }>;
}

export interface AuthMfaAdminSupabase {
  mfa: {
    listFactors(parametros: { userId: string }): Promise<{ data: { factors: FactorMinimo[] } | null; error: unknown }>;
    deleteFactor(parametros: { id: string; userId: string }): Promise<{ data: unknown; error: unknown }>;
  };
}

function aFactor(factor: FactorMinimo): FactorDobleFactor {
  return { id: factor.id, verificado: factor.status === "verified", tipo: factor.factor_type ?? "totp" };
}

/** Se crea por petición con el cliente de servidor que contiene sus cookies. */
export class DobleFactorSupabase implements DobleFactor {
  constructor(
    private readonly auth: AuthMfaSupabase,
    private readonly admin?: AuthMfaAdminSupabase,
  ) {}

  async enrolar(): Promise<InscripcionDobleFactor> {
    // Un factor sin verificar abandonado no debe acumularse: se quita antes
    // de empezar el alta nueva.
    const anteriores = await this.auth.mfa.listFactors();
    for (const factor of anteriores.data?.all ?? []) {
      if (factor.factor_type === "totp" && factor.status !== "verified") {
        await this.auth.mfa.unenroll({ factorId: factor.id });
      }
    }
    const { data, error } = await this.auth.mfa.enroll({ factorType: "totp", friendlyName: "RRHH" });
    if (error || !data) throw new Error("El proveedor de identidad no pudo empezar el alta del doble factor.");
    return {
      factorId: data.id,
      codigoQr: data.totp.qr_code,
      secreto: data.totp.secret,
      uri: data.totp.uri,
    };
  }

  async verificar(factorId: string, codigo: string): Promise<boolean> {
    const { error } = await this.auth.mfa.challengeAndVerify({ factorId, code: codigo });
    return !error;
  }

  async listarFactores(): Promise<readonly FactorDobleFactor[]> {
    const { data, error } = await this.auth.mfa.listFactors();
    if (error || !data) return [];
    return data.all.map(aFactor);
  }

  async desenrolar(factorId: string): Promise<boolean> {
    const { error } = await this.auth.mfa.unenroll({ factorId });
    if (!error) return true;
    // El proveedor solo desenrola con `aal2`; una sesión verificada por
    // dispositivo recordado o por código de respaldo sigue en `aal1`
    // (RN-AUT-20) y la baja se completa por la API de administración.
    if (!this.admin) return false;
    const { data } = await this.auth.getUser();
    if (!data.user || !esUuid(data.user.id)) return false;
    const borrado = await this.admin.mfa.deleteFactor({ id: factorId, userId: data.user.id });
    return !borrado.error;
  }

  async eliminarFactoresDeUsuario(objetivo: UsuarioId): Promise<boolean> {
    if (!this.admin) throw new Error("La administración de factores no está configurada.");
    const { data, error } = await this.admin.mfa.listFactors({ userId: objetivo });
    if (error || !data) return false;
    for (const factor of data.factors) {
      const borrado = await this.admin.mfa.deleteFactor({ id: factor.id, userId: objetivo });
      if (borrado.error) return false;
    }
    return true;
  }

  async detalleSesion(): Promise<DetalleSesionDobleFactor | null> {
    const { data, error } = await this.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims || !esUuid(claims.sub)) return null;
    return {
      usuarioId: uuidDe<"Usuario">(claims.sub),
      sessionId: claims.session_id && esUuid(claims.session_id) ? claims.session_id : null,
      esAal2: claims.aal === "aal2",
    };
  }
}
