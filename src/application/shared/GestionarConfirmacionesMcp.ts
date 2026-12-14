import { exigirEmpresaActiva } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";

/** TK-89: solicitud MCP pendiente de aprobación web de RRHH/ADMIN. */
export interface ConfirmacionMcpPendiente {
  readonly id: number;
  readonly conexionId: number;
  readonly usuarioId: string;
  readonly solicitante: string;
  readonly operacion: string;
  readonly estado: "PENDIENTE" | "CONFIRMADA";
  readonly resumen: Readonly<Record<string, unknown>>;
  readonly creadaEn: Date;
  readonly expiraEn: Date;
  readonly confirmadaEn: Date | null;
}

export interface RegistroConfirmacionesMcp {
  listarPendientes(actor: ContextoUsuario): Promise<readonly ConfirmacionMcpPendiente[]>;
  confirmar(actor: ContextoUsuario, confirmacionId: number): Promise<void>;
  rechazar(actor: ContextoUsuario, confirmacionId: number): Promise<void>;
}

function exigirAprobador(actor: ContextoUsuario): void {
  exigirEmpresaActiva(actor);
  if (actor.perfil !== "RRHH" && actor.perfil !== "ADMIN") {
    throw new DomainError("AUT-SIN-PERMISO", { usuarioId: actor.id });
  }
}

export function crearListarConfirmacionesMcp(registro: RegistroConfirmacionesMcp) {
  return async (actor: ContextoUsuario): Promise<readonly ConfirmacionMcpPendiente[]> => {
    exigirAprobador(actor);
    return registro.listarPendientes(actor);
  };
}

export function crearConfirmarConfirmacionMcp(registro: RegistroConfirmacionesMcp) {
  return async (actor: ContextoUsuario, confirmacionId: number): Promise<void> => {
    exigirAprobador(actor);
    await registro.confirmar(actor, confirmacionId);
  };
}

export function crearRechazarConfirmacionMcp(registro: RegistroConfirmacionesMcp) {
  return async (actor: ContextoUsuario, confirmacionId: number): Promise<void> => {
    exigirAprobador(actor);
    await registro.rechazar(actor, confirmacionId);
  };
}
