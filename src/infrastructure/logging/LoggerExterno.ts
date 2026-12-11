import type { Logger, NivelLog } from "@/application/shared/Logger";
import { crearLoggerConDestino } from "./loggerConDestino";

export interface OpcionesLoggerExterno {
  readonly nivelMinimo?: NivelLog;
  readonly url: string;
  readonly token?: string;
  readonly fetchFn?: typeof fetch;
  readonly timeoutMs?: number;
  readonly escribirFallback?: (linea: string) => void;
}

function senalConTimeout(timeoutMs: number): AbortSignal {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(timeoutMs);
  }
  const controlador = new AbortController();
  setTimeout(() => controlador.abort(), timeoutMs);
  return controlador.signal;
}

/** Destino webhook HTTP: manda el mismo JSON de una línea, con corte por timeout (TK-32). */
export function crearLoggerExterno(opciones: OpcionesLoggerExterno): Logger {
  const fetchFn = opciones.fetchFn ?? fetch;
  const timeoutMs = opciones.timeoutMs ?? 2000;
  return crearLoggerConDestino(
    async (_objeto, linea) => {
      if (!opciones.url) throw new Error("LOG_WEBHOOK_URL no está configurada");
      const respuesta = await fetchFn(opciones.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}),
        },
        body: linea,
        signal: senalConTimeout(timeoutMs),
      });
      if (respuesta && typeof respuesta === "object" && "ok" in respuesta && !respuesta.ok) {
        throw new Error(`El destino externo respondió ${respuesta.status}`);
      }
    },
    { nivelMinimo: opciones.nivelMinimo, escribirFallback: opciones.escribirFallback },
  );
}
