import { cookies } from "next/headers";
import { empresaId as aEmpresaId, type EmpresaId } from "@/domain/shared/Ids";

/**
 * TK-39: la empresa activa de la sesión viaja en una cookie httpOnly de
 * sesión. La cookie no autoriza: cada petición la revalida contra la
 * membresía en la base (ver DrizzleLectorContextoUsuario). Sin cookie o con
 * un valor inválido se resuelve la membresía única, si hay exactamente una.
 */
export const NOMBRE_COOKIE_EMPRESA = "rrhh_empresa_activa";

export async function leerEmpresaActivaDeCookie(): Promise<EmpresaId | null> {
  const valor = (await cookies()).get(NOMBRE_COOKIE_EMPRESA)?.value;
  if (!valor || !/^[0-9]+$/.test(valor)) return null;
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 ? aEmpresaId(numero) : null;
}

export async function fijarEmpresaActiva(id: EmpresaId): Promise<void> {
  (await cookies()).set(NOMBRE_COOKIE_EMPRESA, String(id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}

export async function borrarEmpresaActiva(): Promise<void> {
  (await cookies()).delete(NOMBRE_COOKIE_EMPRESA);
}
