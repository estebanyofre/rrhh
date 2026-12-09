import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

export interface SaldoDisponibleVista {
  readonly anioPeriodo: number;
  readonly diasCorresponden: number;
  readonly diasUsados: number;
  readonly diasPendientes: number;
  readonly disponible: boolean;
}

export interface SolicitudVista {
  readonly id: number;
  readonly anioPeriodo: number;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
  readonly estado: string;
  readonly comentario: string | null;
}

export interface VacacionesEmpleadoVista {
  readonly empleado: {
    readonly id: EmpleadoId;
    readonly legajo: string;
    readonly apellido: string;
    readonly nombres: string;
  };
  readonly saldos: readonly SaldoDisponibleVista[];
  readonly solicitudes: readonly SolicitudVista[];
}

/** UC-24. Saldos y solicitudes de un empleado para pedir vacaciones. Sin `objetivo`, los del propio usuario. */
export function crearConsultarVacacionesEmpleado(lector: {
  consultar(actor: ContextoUsuario, objetivo: EmpleadoId | null): Promise<VacacionesEmpleadoVista | null>;
}) {
  return async (actor: ContextoUsuario, objetivo: EmpleadoId | null): Promise<VacacionesEmpleadoVista | null> => {
    if (!actor.permisos.has("vacaciones:solicitar") && !actor.permisos.has("vacaciones:aprobar")) {
      throw new DomainError("AUT-SIN-PERMISO");
    }
    return lector.consultar(actor, objetivo);
  };
}

export function exigirVerVacaciones(actor: ContextoUsuario): void {
  if (!actor.permisos.has("vacaciones:solicitar") && !actor.permisos.has("vacaciones:aprobar")) {
    exigirPermiso(actor, "vacaciones:solicitar");
  }
}
