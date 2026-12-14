import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { validarSolicitudVacaciones } from "@/domain/vacaciones/services/SolicitudVacaciones";
import { evaluarCoberturaSolicitud, type EvaluarCoberturaSolicitud } from "./AdvertenciaCobertura";

export interface DatosSolicitudVacaciones {
  readonly empleadoId: EmpleadoId;
  readonly anioPeriodo: number;
  readonly desde: string;
  readonly hasta: string;
  readonly comentario: string | null;
  /** TK-71 · RN-VAC-05/06: excepción documentada (mutuo acuerdo o convenio). */
  readonly excepcion?: string | null;
}

export interface ResultadoSolicitudVacacionesMcp {
  readonly solicitudId: number;
  readonly empleadoId: EmpleadoId;
  readonly anioPeriodo: number;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
  readonly advertencia: string | null;
  readonly repetida: boolean;
}

export interface RegistroSolicitudVacacionesMcp {
  solicitarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp,
    datos: DatosSolicitudVacaciones & { dias: number },
    evaluar: EvaluarCoberturaSolicitud,
  ): Promise<ResultadoSolicitudVacacionesMcp>;
}

/** TK-89 · UC-24 por MCP: misma validación y advertencia dentro de la tx. */
export function crearSolicitarVacacionesMcp(registro: RegistroSolicitudVacacionesMcp, hoy: () => string) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosSolicitudVacaciones,
  ): Promise<ResultadoSolicitudVacacionesMcp> => {
    exigirPermiso(actor, "vacaciones:solicitar");
    if (actor.perfil === "EMPLEADO" && actor.empleadoId !== datos.empleadoId) {
      throw new DomainError("AUT-FUERA-DE-ALCANCE", { empleadoId: datos.empleadoId });
    }
    const dias = validarSolicitudVacaciones({ ...datos, hoy: hoy() });
    return registro.solicitarMcp(actor, sello, { ...datos, dias }, evaluarCoberturaSolicitud);
  };
}

/**
 * UC-24 · RN-VAC-05/06/07. Un empleado solo pide para sí; RRHH y Admin pueden
 * pedir para cualquier empleado (M1.4: la carga queda pendiente y sigue el
 * flujo de revisión vigente). La existencia del saldo y que alcance se
 * verifican en la base, con el saldo bloqueado al aprobar (RN-VAC-08).
 *
 * M3.1 (RN-VAC-15): si el registro implementa `solicitarConCobertura`, la
 * advertencia de cobertura se calcula dentro de esa transacción (serializada
 * por grupo) y se devuelve como texto; nunca bloquea la solicitud.
 */
export function crearSolicitarVacaciones(registro: {
  solicitar(actor: ContextoUsuario, datos: DatosSolicitudVacaciones & { dias: number }): Promise<void>;
  solicitarConCobertura?(
    actor: ContextoUsuario, datos: DatosSolicitudVacaciones & { dias: number },
    evaluar: EvaluarCoberturaSolicitud,
  ): Promise<string | null>;
}, hoy: () => string) {
  return async (actor: ContextoUsuario, datos: DatosSolicitudVacaciones): Promise<string | null> => {
    exigirPermiso(actor, "vacaciones:solicitar");
    if (actor.perfil === "EMPLEADO" && actor.empleadoId !== datos.empleadoId) {
      throw new DomainError("AUT-FUERA-DE-ALCANCE", { empleadoId: datos.empleadoId });
    }
    const dias = validarSolicitudVacaciones({ ...datos, hoy: hoy() });
    if (registro.solicitarConCobertura) {
      return registro.solicitarConCobertura(actor, { ...datos, dias }, evaluarCoberturaSolicitud);
    }
    await registro.solicitar(actor, { ...datos, dias });
    return null;
  };
}
