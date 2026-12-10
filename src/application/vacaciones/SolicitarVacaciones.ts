import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { validarSolicitudVacaciones } from "@/domain/vacaciones/services/SolicitudVacaciones";

export interface DatosSolicitudVacaciones {
  readonly empleadoId: EmpleadoId;
  readonly anioPeriodo: number;
  readonly desde: string;
  readonly hasta: string;
  readonly comentario: string | null;
}

/**
 * UC-24 · RN-VAC-05/06/07. Un empleado solo pide para sí; RRHH y Admin pueden
 * pedir para cualquier empleado (M1.4: la carga queda pendiente y sigue el
 * flujo de revisión vigente). La existencia del saldo y que alcance se
 * verifican en la base, con el saldo bloqueado al aprobar (RN-VAC-08).
 */
export function crearSolicitarVacaciones(registro: {
  solicitar(actor: ContextoUsuario, datos: DatosSolicitudVacaciones & { dias: number }): Promise<void>;
}, hoy: () => string) {
  return async (actor: ContextoUsuario, datos: DatosSolicitudVacaciones): Promise<void> => {
    exigirPermiso(actor, "vacaciones:solicitar");
    if (actor.perfil === "EMPLEADO" && actor.empleadoId !== datos.empleadoId) {
      throw new DomainError("AUT-FUERA-DE-ALCANCE", { empleadoId: datos.empleadoId });
    }
    const dias = validarSolicitudVacaciones({ ...datos, hoy: hoy() });
    await registro.solicitar(actor, { ...datos, dias });
  };
}
