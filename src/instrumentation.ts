import type { Instrumentation } from "next";
import type { Logger } from "@/application/shared/Logger";
import { crearLoggerDesdeEntorno } from "@/infrastructure/logging/destino";
import { requestIdDesdeRegistro } from "@/infrastructure/logging/requestId";

export interface SolicitudParaLog {
  readonly path: string;
  readonly method: string;
  readonly headers: Record<string, string | string[] | undefined>;
}

export interface ContextoParaLog {
  readonly routePath: string;
  readonly routeType: string;
  readonly routerKind: string;
  readonly renderSource?: string;
}

const ENCABEZADOS_PERMITIDOS = new Set(["user-agent"]);

function digestDe(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const digest = (error as Record<string, unknown>).digest;
  return typeof digest === "string" && digest ? digest : undefined;
}

/**
 * Red de seguridad de Next.js: registra todo error que llega al servidor y
 * no pasó por el contenedor. Los headers van en allowlist (`user-agent`
 * truncado por el redactor); nunca `cookie` ni `authorization`.
 */
export function crearOnRequestError(logger: Logger) {
  return async (
    error: unknown,
    request: SolicitudParaLog,
    context: ContextoParaLog,
  ): Promise<void> => {
    try {
      const contexto: Record<string, unknown> = {
        metodo: request.method,
        routePath: context.routePath,
        routeType: context.routeType,
        routerKind: context.routerKind,
      };
      if (context.renderSource) contexto.renderSource = context.renderSource;
      const digest = digestDe(error);
      if (digest) contexto.digest = digest;
      for (const [clave, valor] of Object.entries(request.headers)) {
        if (!ENCABEZADOS_PERMITIDOS.has(clave.toLowerCase())) continue;
        const primero = Array.isArray(valor) ? valor[0] : valor;
        if (typeof primero === "string" && primero) contexto[clave.toLowerCase()] = primero;
      }
      await logger.registrar({
        operacion: context.routePath || "desconocida",
        error,
        requestId: requestIdDesdeRegistro(request.headers),
        ruta: request.path.split("?")[0],
        contexto,
      });
    } catch {
      // La red de seguridad nunca puede romper la respuesta.
    }
  };
}

let loggerUnico: Logger | undefined;

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  loggerUnico ??= crearLoggerDesdeEntorno();
  await crearOnRequestError(loggerUnico)(error, request, context);
};
