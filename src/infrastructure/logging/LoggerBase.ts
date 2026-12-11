import type { Logger, NivelLog } from "@/application/shared/Logger";
import postgres from "postgres";
import { crearLoggerConDestino } from "./loggerConDestino";

export interface FilaLog {
  readonly nivel: NivelLog;
  readonly operacion: string;
  readonly requestId: string | null;
  readonly codigo: string | null;
  readonly contexto: unknown;
  readonly detalle: unknown;
}

export interface OpcionesLoggerBase {
  readonly nivelMinimo?: NivelLog;
  readonly insertar?: (fila: FilaLog) => Promise<void>;
  readonly escribirFallback?: (linea: string) => void;
}

const globalParaLogs = globalThis as unknown as {
  clienteLogs?: ReturnType<typeof postgres>;
};

/**
 * Conexión separada para escribir logs: fuera de la transacción de negocio,
 * así un rollback nunca puede borrar el registro del error (TK-32).
 */
function obtenerClienteLogs(): ReturnType<typeof postgres> {
  if (!globalParaLogs.clienteLogs) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL no está configurada");
    globalParaLogs.clienteLogs = postgres(url, { max: 2, prepare: false });
  }
  return globalParaLogs.clienteLogs;
}

async function insertarEnBase(fila: FilaLog): Promise<void> {
  const sql = obtenerClienteLogs();
  await sql`
    insert into public.logs_aplicacion (nivel, operacion, request_id, codigo, contexto, detalle)
    values (
      ${fila.nivel},
      ${fila.operacion},
      ${fila.requestId},
      ${fila.codigo},
      ${sql.json(fila.contexto as never)},
      ${sql.json(fila.detalle as never)}
    )
  `;
}

function filaDesdeObjeto(objeto: Record<string, unknown>): FilaLog {
  const error = (objeto.error ?? {}) as Record<string, unknown>;
  const contexto: Record<string, unknown> = { ...objeto };
  delete contexto.error;
  const codigo = typeof error.codigoDominio === "string"
    ? error.codigoDominio
    : typeof error.codigo === "string"
      ? error.codigo
      : typeof error.nombre === "string"
        ? error.nombre
        : null;
  return {
    nivel: (typeof objeto.nivel === "string" ? objeto.nivel : "error") as NivelLog,
    operacion: typeof objeto.operacion === "string" ? objeto.operacion : "desconocida",
    requestId: typeof objeto.requestId === "string" ? objeto.requestId : null,
    codigo,
    contexto,
    detalle: error,
  };
}

/** Destino PostgreSQL: inserta en `logs_aplicacion` como `rrhh_app`, solo INSERT (ver ADR 0014). */
export function crearLoggerBase(opciones: OpcionesLoggerBase = {}): Logger {
  const insertar = opciones.insertar ?? insertarEnBase;
  return crearLoggerConDestino(
    async (objeto) => {
      await insertar(filaDesdeObjeto(objeto));
    },
    { nivelMinimo: opciones.nivelMinimo, escribirFallback: opciones.escribirFallback },
  );
}
