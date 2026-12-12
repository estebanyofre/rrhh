import { createHash, randomBytes, randomInt } from "node:crypto";
import { CANTIDAD_CODIGOS_RESPALDO } from "@/domain/identidad/DobleFactor";

/**
 * TK-56: secretos del doble factor que viven solo en infraestructura.
 * Los códigos de respaldo y el token del dispositivo recordado se guardan
 * en la base únicamente como SHA-256 (RN-AUT-18, RN-AUT-19).
 */

export function sha256Hex(texto: string): string {
  return createHash("sha256").update(texto, "utf8").digest("hex");
}

const ALFABETO_CODIGO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Diez códigos de respaldo en claro, para mostrarlos una sola vez (RN-AUT-18). */
export function generarCodigosRespaldo(): string[] {
  return Array.from({ length: CANTIDAD_CODIGOS_RESPALDO }, () => {
    const plano = Array.from({ length: 12 }, () =>
      ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]).join("");
    return `${plano.slice(0, 4)}-${plano.slice(4, 8)}-${plano.slice(8)}`;
  });
}

/**
 * Token aleatorio de 32 bytes para la cookie del dispositivo: al navegador
 * va el token y a la base solo su hash.
 */
export function generarTokenDispositivo(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sha256Hex(token) };
}
