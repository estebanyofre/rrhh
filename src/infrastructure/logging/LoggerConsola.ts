import type { Logger, NivelLog } from "@/application/shared/Logger";
import { crearLoggerConDestino } from "./loggerConDestino";

export interface OpcionesLoggerConsola {
  readonly nivelMinimo?: NivelLog;
  readonly escribir?: (nivel: NivelLog, linea: string) => void;
  readonly escribirFallback?: (linea: string) => void;
}

function escribirEnConsola(nivel: NivelLog, linea: string): void {
  if (nivel === "warn") console.warn(linea);
  else if (nivel === "error") console.error(linea);
  else console.log(linea);
}

/** Destino stdout JSON: una línea por registro, capturada por Vercel en producción y por la terminal en local. */
export function crearLoggerConsola(opciones: OpcionesLoggerConsola = {}): Logger {
  const escribir = opciones.escribir ?? escribirEnConsola;
  return crearLoggerConDestino(
    (objeto, linea) => {
      const nivel = (typeof objeto.nivel === "string" ? objeto.nivel : "error") as NivelLog;
      escribir(nivel, linea);
    },
    { nivelMinimo: opciones.nivelMinimo, escribirFallback: opciones.escribirFallback },
  );
}
