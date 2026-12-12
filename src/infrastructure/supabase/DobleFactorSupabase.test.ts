import { describe, expect, it, vi } from "vitest";
import { uuidDe } from "@/domain/shared/Ids";
import { DobleFactorSupabase, type AuthMfaSupabase, type AuthMfaAdminSupabase } from "./DobleFactorSupabase";

const usuarioId = "00000000-0000-4000-8000-000000000105";

function authFalso(): AuthMfaSupabase {
  return {
    mfa: {
      enroll: vi.fn(async () => ({
        data: { id: "factor-nuevo", totp: { qr_code: "data:,qr", secret: "SECRETO", uri: "otpauth://x" } },
        error: null,
      })),
      challengeAndVerify: vi.fn(async () => ({ data: {}, error: null })),
      listFactors: vi.fn(async () => ({
        data: { all: [{ id: "factor-viejo", factor_type: "totp", status: "unverified" }] },
        error: null,
      })),
      unenroll: vi.fn(async () => ({ data: { id: "factor-viejo" }, error: null })),
    },
    getUser: vi.fn(async () => ({ data: { user: { id: usuarioId } }, error: null })),
    getClaims: vi.fn(async () => ({
      data: { claims: { sub: usuarioId, aal: "aal2", session_id: "22222222-2222-4222-8222-222222222222" } },
      error: null,
    })),
  };
}

describe("DobleFactorSupabase", () => {
  it("enrolar descarta factores sin verificar anteriores y devuelve QR y secreto", async () => {
    const auth = authFalso();
    const resultado = await new DobleFactorSupabase(auth).enrolar();
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: "factor-viejo" });
    expect(resultado).toEqual({
      factorId: "factor-nuevo",
      codigoQr: "data:,qr",
      secreto: "SECRETO",
      uri: "otpauth://x",
    });
  });

  it("verificar presenta el código contra el factor y reporta el resultado", async () => {
    const auth = authFalso();
    await expect(new DobleFactorSupabase(auth).verificar("factor-1", "123456")).resolves.toBe(true);
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: "factor-1", code: "123456" });
  });

  it("desenrolar usa la sesión y, si el proveedor lo rechaza, la API de administración", async () => {
    const auth = authFalso();
    vi.mocked(auth.mfa.unenroll).mockResolvedValue({ data: null, error: new Error("aal1") });
    const admin: AuthMfaAdminSupabase = {
      mfa: {
        listFactors: vi.fn(async () => ({ data: { factors: [] }, error: null })),
        deleteFactor: vi.fn(async () => ({ data: { id: "factor-1" }, error: null })),
      },
    };
    const resultado = await new DobleFactorSupabase(auth, admin).desenrolar("factor-1");
    expect(resultado).toBe(true);
    expect(admin.mfa.deleteFactor).toHaveBeenCalledWith({ id: "factor-1", userId: usuarioId });
  });

  it("eliminarFactoresDeUsuario borra cada factor de la otra persona por la API de administración", async () => {
    const auth = authFalso();
    const admin: AuthMfaAdminSupabase = {
      mfa: {
        listFactors: vi.fn(async () => ({
          data: { factors: [{ id: "f1", factor_type: "totp", status: "verified" }, { id: "f2", factor_type: "totp", status: "unverified" }] },
          error: null,
        })),
        deleteFactor: vi.fn(async () => ({ data: { id: "f1" }, error: null })),
      },
    };
    const objetivo = uuidDe<"Usuario">(usuarioId);
    await expect(new DobleFactorSupabase(auth, admin).eliminarFactoresDeUsuario(objetivo)).resolves.toBe(true);
    expect(admin.mfa.listFactors).toHaveBeenCalledWith({ userId: usuarioId });
    expect(admin.mfa.deleteFactor).toHaveBeenCalledTimes(2);
  });

  it("detalleSesion lee aal y session_id de los claims firmados", async () => {
    await expect(new DobleFactorSupabase(authFalso()).detalleSesion()).resolves.toEqual({
      usuarioId,
      sessionId: "22222222-2222-4222-8222-222222222222",
      esAal2: true,
    });
  });
});
