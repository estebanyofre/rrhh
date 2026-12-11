import type { NivelLog, RegistroDeError } from "@/application/shared/Logger";
import { DomainError } from "@/domain/shared/DomainError";
import { redactarEntrada } from "./redactar";
import { serializarError } from "./serializarError";

export function nivelDelRegistro(registro: RegistroDeError): NivelLog {
  if (registro.nivel) return registro.nivel;
  return registro.error instanceof DomainError ? "warn" : "error";
}

/**
 * Arma el objeto de una línea de log: nivel, hora, operación, correlación de
 * la petición, actor resumido, entrada redactada y error serializado.
 */
export function armarRegistro(registro: RegistroDeError): {
  nivel: NivelLog;
  objeto: Record<string, unknown>;
} {
  const nivel = nivelDelRegistro(registro);
  const objeto: Record<string, unknown> = {
    nivel,
    hora: new Date().toISOString(),
    operacion: registro.operacion,
  };
  if (registro.requestId) objeto.requestId = registro.requestId;
  if (registro.ruta) objeto.ruta = registro.ruta;
  if (registro.actor) objeto.actor = redactarEntrada(registro.actor);
  if (registro.entrada !== undefined) objeto.entrada = redactarEntrada(registro.entrada);
  objeto.error = serializarError(registro.error);
  if (registro.contexto) objeto.contexto = redactarEntrada(registro.contexto);
  return { nivel, objeto };
}
