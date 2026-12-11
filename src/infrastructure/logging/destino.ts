import type { Logger, NivelLog } from "@/application/shared/Logger";
import { crearLoggerConsola } from "./LoggerConsola";
import { crearLoggerBase, type FilaLog } from "./LoggerBase";
import { crearLoggerExterno } from "./LoggerExterno";

export type DestinoLog = "consola" | "base" | "externo";

export interface DependenciasLogger {
  readonly escribir?: (nivel: NivelLog, linea: string) => void;
  readonly escribirFallback?: (linea: string) => void;
  readonly insertar?: (fila: FilaLog) => Promise<void>;
  readonly fetchFn?: typeof fetch;
  readonly timeoutMs?: number;
}

type Entorno = Record<string, string | undefined>;

const NIVELES: readonly NivelLog[] = ["debug", "info", "warn", "error"];

/** `LOG_DESTINO=consola|base|externo` (default `consola`); un valor inválido vuelve a consola. */
export function destinoDesdeEntorno(entorno: Entorno): DestinoLog {
  const destino = entorno.LOG_DESTINO?.trim().toLowerCase();
  return destino === "base" || destino === "externo" ? destino : "consola";
}

/** `LOG_NIVEL=debug|info|warn|error` (default `info`); un valor inválido vuelve a `info`. */
export function nivelMinimoDesdeEntorno(entorno: Entorno): NivelLog {
  const nivel = entorno.LOG_NIVEL?.trim().toLowerCase();
  return NIVELES.includes(nivel as NivelLog) ? (nivel as NivelLog) : "info";
}

const globalLogger = globalThis as unknown as { loggerUnico?: Logger };

/**
 * Crea el logger según el entorno. Sin dependencias inyectadas devuelve un
 * único logger compartido por el proceso del servidor.
 */
export function crearLoggerDesdeEntorno(
  entorno: Entorno = process.env,
  dependencias?: DependenciasLogger,
): Logger {
  if (!dependencias && entorno === process.env) {
    globalLogger.loggerUnico ??= crearLoggerDesdeEntorno(entorno, {});
    return globalLogger.loggerUnico;
  }
  const deps = dependencias ?? {};
  const nivelMinimo = nivelMinimoDesdeEntorno(entorno);
  const destino = destinoDesdeEntorno(entorno);

  if (destino === "base" && (deps.insertar || entorno.DATABASE_URL)) {
    return crearLoggerBase({
      nivelMinimo,
      insertar: deps.insertar,
      escribirFallback: deps.escribirFallback,
    });
  }
  if (destino === "externo" && (deps.fetchFn || entorno.LOG_WEBHOOK_URL)) {
    return crearLoggerExterno({
      nivelMinimo,
      url: entorno.LOG_WEBHOOK_URL ?? "",
      token: entorno.LOG_WEBHOOK_TOKEN,
      fetchFn: deps.fetchFn,
      timeoutMs: deps.timeoutMs,
      escribirFallback: deps.escribirFallback,
    });
  }
  return crearLoggerConsola({
    nivelMinimo,
    escribir: deps.escribir,
    escribirFallback: deps.escribirFallback,
  });
}
