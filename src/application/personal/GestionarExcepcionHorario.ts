import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { esFechaISO, validarExcepcionSuelta, type ExcepcionHorario } from "@/domain/personal/Horario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * UC-41: agregar, cambiar o quitar la excepción puntual de una fecha sobre la
 * vigencia abierta del horario (RN-HOR-08). Agregar sobre una fecha con
 * excepción existente la reemplaza (cambiar); quitar la elimina. Feriados y
 * cambios de un día se cargan así; su efecto en las horas pagables se define
 * en M2.3.
 */
export interface RegistroExcepcionesHorario {
  agregar(actor: ContextoUsuario, empleadoId: EmpleadoId, excepcion: ExcepcionHorario): Promise<void>;
  quitar(actor: ContextoUsuario, empleadoId: EmpleadoId, fecha: string): Promise<void>;
}

export interface ResultadoExcepcionHorarioMcp {
  readonly excepcionId: number;
  readonly horarioId: number;
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly repetida: boolean;
}

export interface ResultadoQuitarExcepcionHorarioMcp {
  readonly excepcionId: number;
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly eliminada: true;
  readonly repetida: boolean;
}

export interface RegistroExcepcionesHorarioMcp {
  agregarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, excepcion: ExcepcionHorario,
  ): Promise<ResultadoExcepcionHorarioMcp>;
  quitarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, fecha: string,
  ): Promise<ResultadoQuitarExcepcionHorarioMcp>;
}

/** TK-89 · UC-41 por MCP: agregar o reemplazar una excepción puntual. */
export function crearAgregarExcepcionHorarioMcp(registro: Pick<RegistroExcepcionesHorarioMcp, "agregarMcp">) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, excepcion: ExcepcionHorario,
  ): Promise<ResultadoExcepcionHorarioMcp> => {
    exigirPermiso(actor, "personal:escribir");
    validarExcepcionSuelta(excepcion);
    return registro.agregarMcp(actor, sello, empleadoId, excepcion);
  };
}

/** TK-89 · UC-41 por MCP: quitar una excepción puntual. */
export function crearQuitarExcepcionHorarioMcp(registro: Pick<RegistroExcepcionesHorarioMcp, "quitarMcp">) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, fecha: string,
  ): Promise<ResultadoQuitarExcepcionHorarioMcp> => {
    exigirPermiso(actor, "personal:escribir");
    if (!esFechaISO(fecha)) throw new DomainError("HOR-EXCEPCION-INVALIDA", { fecha });
    return registro.quitarMcp(actor, sello, empleadoId, fecha);
  };
}

export function crearAgregarExcepcionHorario(registro: Pick<RegistroExcepcionesHorario, "agregar">) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, excepcion: ExcepcionHorario): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    // Valida fecha, coherencia y tramos; la vigencia abierta la verifica la base.
    validarExcepcionSuelta(excepcion);
    await registro.agregar(actor, empleadoId, excepcion);
  };
}

export function crearQuitarExcepcionHorario(registro: Pick<RegistroExcepcionesHorario, "quitar">) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, fecha: string): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    if (!esFechaISO(fecha)) throw new DomainError("HOR-EXCEPCION-INVALIDA", { fecha });
    await registro.quitar(actor, empleadoId, fecha);
  };
}
