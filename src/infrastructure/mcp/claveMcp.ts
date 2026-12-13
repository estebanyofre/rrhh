import { createHash, randomBytes } from "node:crypto";

const PREFIJO = "rrhh_mcp_";
const BYTES_SECRETO = 32;

function calcularHuella(secreto: string): string {
  return createHash("sha256").update(secreto, "utf8").digest("hex");
}

export function emitirClaveMcp(): { secreto: string; huella: string } {
  const secreto = PREFIJO + randomBytes(BYTES_SECRETO).toString("base64url");
  return { secreto, huella: calcularHuella(secreto) };
}

export function huellaClaveMcp(secreto: string): string | null {
  if (!secreto.startsWith(PREFIJO) || secreto.length !== PREFIJO.length + 43) return null;
  const valor = secreto.slice(PREFIJO.length);
  const bytes = Buffer.from(valor, "base64url");
  if (bytes.length !== BYTES_SECRETO || bytes.toString("base64url") !== valor) return null;
  return calcularHuella(secreto);
}
