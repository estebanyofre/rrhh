import type { ContextoUsuario } from "./ContextoUsuario";

export type NivelLog = "debug" | "info" | "warn" | "error";

/**
 * Resumen del actor que se puede guardar en un log técnico: quién ejecutó la
 * operación por perfil, permisos y alcance. Nunca lleva email ni nombre.
 */
export interface ResumenActor {
  readonly id: string | number;
  readonly perfil: string | null;
  readonly permisos: readonly string[];
  readonly alcance: string | { readonly tipo: string; readonly unidades: readonly (string | number)[] };
  readonly empleadoId: string | number | null;
  readonly empresaId?: string | number | null;
  readonly esSuperAdmin?: boolean;
}

export interface RegistroDeError {
  /** Si falta, el adaptador usa `warn` para `DomainError` y `error` en los demás casos. */
  readonly nivel?: NivelLog;
  readonly operacion: string;
  readonly error: unknown;
  /**
   * Variables de entrada ya validadas de la función que falló. El adaptador
   * las redacta por campo antes de escribirlas en cualquier destino.
   */
  readonly entrada?: unknown;
  readonly actor?: ResumenActor;
  readonly requestId?: string;
  readonly ruta?: string;
  readonly contexto?: Readonly<Record<string, unknown>>;
}

/**
 * Puerto de registro de errores del servidor. Lo implementan los adaptadores
 * de `infrastructure/logging`; ninguna implementación puede lanzar una
 * excepción hacia el negocio (TK-32, LOG-04).
 */
export interface Logger {
  registrar(registro: RegistroDeError): Promise<void>;
}

export function resumirActor(usuario: ContextoUsuario): ResumenActor {
  return {
    id: usuario.id,
    perfil: usuario.perfil, empresaId: usuario.empresaId, esSuperAdmin: usuario.esSuperAdmin,
    permisos: [...usuario.permisos].sort(),
    alcance: usuario.alcance.tipo === "TODAS"
      ? "TODAS"
      : { tipo: "UNIDADES", unidades: [...usuario.alcance.unidades] },
    empleadoId: usuario.empleadoId ?? null,
  };
}

/** Reconoce un `ContextoUsuario` entre los argumentos de una operación, venga primero o no. */
export function esContextoUsuario(valor: unknown): valor is ContextoUsuario {
  if (typeof valor !== "object" || valor === null) return false;
  const candidato = valor as Record<string, unknown>;
  return typeof candidato.perfil === "string"
    && (candidato.permisos instanceof Set || Array.isArray(candidato.permisos))
    && typeof candidato.alcance === "object"
    && candidato.alcance !== null
    && typeof (candidato.alcance as Record<string, unknown>).tipo === "string"
    && (typeof candidato.id === "string" || typeof candidato.id === "number");
}

export function resumenSiEsContexto(valor: unknown): ResumenActor | undefined {
  return esContextoUsuario(valor)
    ? resumirActor({
        ...valor,
        permisos: valor.permisos instanceof Set ? valor.permisos : new Set(valor.permisos as unknown as readonly string[]),
      })
    : undefined;
}
