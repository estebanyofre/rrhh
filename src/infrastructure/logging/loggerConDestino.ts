import type { Logger, NivelLog, RegistroDeError } from "@/application/shared/Logger";
import { intentarMarcarRegistrado } from "./erroresRegistrados";
import { armarRegistro } from "./registroJson";

export type DestinoDeRegistro = (
  objeto: Record<string, unknown>,
  linea: string,
) => Promise<void> | void;

export interface OpcionesLoggerConDestino {
  readonly nivelMinimo?: NivelLog;
  readonly escribirFallback?: (linea: string) => void;
}

const ORDEN: Record<NivelLog, number> = { debug: 0, info: 1, warn: 2, error: 3 };

function lineaMinima(registro: RegistroDeError): string {
  return JSON.stringify({
    nivel: "error",
    hora: new Date().toISOString(),
    operacion: registro.operacion || "desconocida",
    mensaje: "No se pudo registrar el error en el destino configurado",
  });
}

/**
 * Núcleo común de todos los destinos: deduplica por instancia, filtra por
 * nivel, arma la línea redactada y garantiza que registrar un error nunca
 * lance una excepción hacia la operación de negocio (LOG-04/LOG-05).
 */
export function crearLoggerConDestino(
  destino: DestinoDeRegistro,
  opciones: OpcionesLoggerConDestino = {},
): Logger {
  const nivelMinimo = opciones.nivelMinimo ?? "info";
  const escribirFallback = opciones.escribirFallback
    ?? ((linea: string) => { console.error(linea); });

  const fallbackSeguro = (linea: string) => {
    try {
      escribirFallback(linea);
    } catch {
      // Ni el fallback puede romper la petición.
    }
  };

  return {
    async registrar(registro: RegistroDeError): Promise<void> {
      try {
        if (!intentarMarcarRegistrado(registro.error)) return;
        const { nivel, objeto } = armarRegistro(registro);
        if (ORDEN[nivel] < ORDEN[nivelMinimo]) return;
        const linea = JSON.stringify(objeto);
        try {
          await destino(objeto, linea);
        } catch {
          fallbackSeguro(linea);
        }
      } catch {
        try {
          fallbackSeguro(lineaMinima(registro));
        } catch {
          // Silencio absoluto: el logger nunca propaga.
        }
      }
    },
  };
}
