import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import { puedeCancelarSolicitudPropia } from "@/domain/vacaciones/services/ResolverSolicitudVacaciones";

export type SolicitudVacacionesId = IdDe<"SolicitudVacaciones">;

/** UC-25 · RN-VAC-08/09. El registro bloquea el saldo y verifica que alcance y que no se solape. */
export function crearAprobarSolicitudVacaciones(registro: {
  aprobar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId): Promise<void>;
}) {
  return async (actor: ContextoUsuario, solicitud: SolicitudVacacionesId): Promise<void> => {
    exigirPermiso(actor, "vacaciones:aprobar");
    await registro.aprobar(actor, solicitud);
  };
}

/** UC-25 · RN-VAC-10: rechazar exige motivo. */
export function crearRechazarSolicitudVacaciones(registro: {
  rechazar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, motivo: string): Promise<void>;
}) {
  return async (actor: ContextoUsuario, solicitud: SolicitudVacacionesId, motivo: string): Promise<void> => {
    exigirPermiso(actor, "vacaciones:aprobar");
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("VAC-MOTIVO-REQUERIDO");
    await registro.rechazar(actor, solicitud, limpio);
  };
}

export type PestaniaRevision = "pendientes" | "aprobadas" | "historial";

export interface SolicitudRevisionVista {
  readonly id: number;
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly unidad: string;
  readonly anioPeriodo: number;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
  readonly estado: string;
  readonly comentario: string | null;
  readonly motivoRechazo: string | null;
}

/** UC-25. Cola de solicitudes según el alcance del aprobador (un jefe, solo sus unidades). */
export function crearConsultarSolicitudesRevision(lector: {
  consultarRevision(actor: ContextoUsuario, pestania: PestaniaRevision): Promise<readonly SolicitudRevisionVista[]>;
}) {
  return async (actor: ContextoUsuario, pestania: PestaniaRevision) => {
    exigirPermiso(actor, "vacaciones:aprobar");
    return lector.consultarRevision(actor, pestania);
  };
}

/** RN-VAC-11 para la pantalla: RRHH cancela siempre; el propio empleado, según la regla. */
export function puedeCancelarEnVista(
  actor: ContextoUsuario,
  solicitud: { readonly estado: string; readonly desde: string },
  hoy: string,
): boolean {
  if (!actor.permisos.has("vacaciones:solicitar")) return false;
  if (actor.perfil === "RRHH" || actor.perfil === "ADMIN") {
    return solicitud.estado === "SOLICITADA" || solicitud.estado === "APROBADA";
  }
  return puedeCancelarSolicitudPropia(solicitud.estado, hoy, solicitud.desde);
}

/** UC-26 · RN-VAC-11. Cancelar devuelve los días al saldo porque deja de estar aprobada. */
export function crearCancelarSolicitudVacaciones(registro: {
  cancelar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, comentario: string | null): Promise<void>;
}) {
  return async (actor: ContextoUsuario, solicitud: SolicitudVacacionesId, comentario: string | null): Promise<void> => {
    exigirPermiso(actor, "vacaciones:solicitar");
    await registro.cancelar(actor, solicitud, comentario?.trim() ? comentario.trim() : null);
  };
}
