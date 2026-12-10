import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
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
