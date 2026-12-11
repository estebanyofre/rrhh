import { DomainError } from "@/domain/shared/DomainError";
import { redactarEntrada } from "./redactar";

const MAX_MENSAJE = 500;
const MAX_STACK = 3000;
const MAX_CAUSAS = 3;

export interface ErrorSerializado {
  readonly nombre: string;
  readonly mensaje: string;
  readonly stack?: string;
  readonly codigo?: string;
  readonly codigoDominio?: string;
  readonly parametros?: unknown;
  readonly digest?: string;
  readonly cause?: ErrorSerializado;
}

function truncar(texto: string, maximo: number): string {
  return texto.length <= maximo ? texto : `${texto.slice(0, maximo)}…[${texto.length} caracteres]`;
}

function leer(error: object, campo: string): unknown {
  try {
    return (error as Record<string, unknown>)[campo];
  } catch {
    return undefined;
  }
}

/**
 * Mismo digest que asigna Next.js al error que llega a la pantalla (ver
 * `create-error-handler` en el paquete): string-hash de `mensaje + stack`.
 * Calcularlo acá permite correlacionar la línea del wrapper —que se escribe
 * antes del boundary— con el código que muestra la UI, sin esperar a
 * `onRequestError` ni duplicar el registro (TK-32).
 */
function digestDe(mensaje: string, stack: string): string {
  let hash = 5381;
  const texto = mensaje + stack;
  for (let i = texto.length; i > 0;) {
    hash = (hash * 33) ^ texto.charCodeAt(--i);
  }
  return String(hash >>> 0);
}

function comoTexto(valor: unknown): string | undefined {
  if (typeof valor === "string" && valor) return valor;
  if (typeof valor === "number") return String(valor);
  return undefined;
}

function serializar(error: unknown, profundidad: number, vistos: Set<object>): ErrorSerializado {
  if (typeof error !== "object" || error === null) {
    return { nombre: "ValorNoError", mensaje: truncar(String(error), MAX_MENSAJE) };
  }
  if (vistos.has(error)) return { nombre: "[circular]", mensaje: "causa repetida" };
  vistos.add(error);

  const mensaje = leer(error, "message");
  const serializado: {
    nombre: string;
    mensaje: string;
    stack?: string;
    codigo?: string;
    codigoDominio?: string;
    parametros?: unknown;
    digest?: string;
    cause?: ErrorSerializado;
  } = {
    nombre: comoTexto(leer(error, "name")) ?? "Error",
    mensaje: truncar(typeof mensaje === "string" ? mensaje : String(error), MAX_MENSAJE),
  };

  const stack = leer(error, "stack");
  if (typeof stack === "string" && stack) serializado.stack = truncar(stack, MAX_STACK);

  // Solo se leen estos campos: `detail`, `hint` y `query` de Postgres/Drizzle
  // pueden traer valores de filas y nunca llegan al log (LOG-01).
  const codigo = comoTexto(leer(error, "code"));
  if (codigo) serializado.codigo = codigo;

  if (error instanceof DomainError) {
    serializado.codigoDominio = error.codigo;
    serializado.parametros = redactarEntrada(error.parametros);
  } else {
    const codigoDominio = comoTexto(leer(error, "codigo"));
    if (codigoDominio) serializado.codigoDominio = codigoDominio;
  }

  const digest = comoTexto(leer(error, "digest"))
    ?? (typeof mensaje === "string" && typeof stack === "string" && stack
      ? digestDe(mensaje, stack)
      : undefined);
  if (digest) serializado.digest = digest;

  const cause = leer(error, "cause");
  if (cause !== undefined && profundidad < MAX_CAUSAS) {
    serializado.cause = serializar(cause, profundidad + 1, vistos);
  }
  return serializado;
}

/** Serializa un error con stack y cadena de `cause` acotadas, sin campos internos de la base (LOG-01). */
export function serializarError(error: unknown): ErrorSerializado {
  return serializar(error, 0, new Set());
}
