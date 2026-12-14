import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import { puedeCancelarSolicitudPropia } from "@/domain/vacaciones/services/ResolverSolicitudVacaciones";
import { advertenciaAvisoVacaciones } from "@/domain/vacaciones/services/SolicitudVacaciones";
import { evaluarCoberturaSolicitud, type EvaluarCoberturaSolicitud } from "./AdvertenciaCobertura";

export type SolicitudVacacionesId = IdDe<"SolicitudVacaciones">;

export interface DestinatarioSolicitudVacaciones {
  readonly email: string | null;
  readonly nombres: string;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
}

export interface AvisoSolicitudVacaciones extends Omit<DestinatarioSolicitudVacaciones, "email"> {
  readonly email: string;
  readonly resultado: "APROBADA" | "RECHAZADA";
  readonly motivo?: string;
}

/** T7.2: el correo avisa la resolución; si falla, la decisión ya guardada no se revierte. */
export interface ProveedorCorreoVacaciones {
  enviarAvisoSolicitud(aviso: AvisoSolicitudVacaciones): Promise<void>;
}

async function avisar(
  correo: ProveedorCorreoVacaciones | undefined,
  destinatario: DestinatarioSolicitudVacaciones | null | void,
  resultado: "APROBADA" | "RECHAZADA",
  motivo?: string,
): Promise<void> {
  if (!correo || !destinatario?.email) return;
  try {
    await correo.enviarAvisoSolicitud({ ...destinatario, email: destinatario.email, resultado, motivo });
  } catch {
    // El aviso es posterior a la resolución persistida; no debe revertirla.
  }
}

/**
 * UC-25 · RN-VAC-08/09 con M3.1 (RN-VAC-15): si el registro implementa
 * `aprobarConCobertura`, la advertencia se calcula dentro de la transacción de
 * aprobación (grupos bloqueados para serializar) y se devuelve como texto no
 * bloqueante; los errores de saldo/solapamiento siguen propagando.
 */
/** TK-71 · RN-VAC-17: notificación escrita del inicio (art. 154). */
export interface AvisoVacaciones {
  readonly fecha: string;
  readonly medio: string;
}

export function crearAprobarSolicitudVacaciones(
  registro: {
    aprobar?(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, aviso?: AvisoVacaciones): Promise<DestinatarioSolicitudVacaciones | null | void>;
    aprobarConCobertura?(
      actor: ContextoUsuario, solicitud: SolicitudVacacionesId,
      evaluar: EvaluarCoberturaSolicitud, aviso?: AvisoVacaciones,
    ): Promise<{ advertencia: string | null; destinatario: DestinatarioSolicitudVacaciones | null }>;
  },
  correo?: ProveedorCorreoVacaciones,
) {
  return async (actor: ContextoUsuario, solicitud: SolicitudVacacionesId, aviso?: AvisoVacaciones): Promise<string | null> => {
    exigirPermiso(actor, "vacaciones:aprobar");
    if (aviso && aviso.medio.trim() === "") throw new DomainError("VAC-AVISO-MEDIO-REQUERIDO");
    const advertenciaAviso = (destinatario: DestinatarioSolicitudVacaciones | null | void): string | null =>
      aviso && destinatario ? advertenciaAvisoVacaciones(destinatario.desde, aviso.fecha) : null;
    if (registro.aprobarConCobertura) {
      const { advertencia, destinatario } = await registro.aprobarConCobertura(actor, solicitud, evaluarCoberturaSolicitud, aviso);
      await avisar(correo, destinatario, "APROBADA");
      const avisoTxt = advertenciaAviso(destinatario);
      return [advertencia, avisoTxt].filter(Boolean).join(" ") || null;
    }
    if (!registro.aprobar) throw new DomainError("AUT-SIN-PERMISO");
    const destinatario = await registro.aprobar(actor, solicitud, aviso);
    await avisar(correo, destinatario, "APROBADA");
    return advertenciaAviso(destinatario);
  };
}

/** UC-25 · RN-VAC-10: rechazar exige motivo. */
export function crearRechazarSolicitudVacaciones(
  registro: {
    rechazar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, motivo: string): Promise<DestinatarioSolicitudVacaciones | null | void>;
  },
  correo?: ProveedorCorreoVacaciones,
) {
  return async (actor: ContextoUsuario, solicitud: SolicitudVacacionesId, motivo: string): Promise<void> => {
    exigirPermiso(actor, "vacaciones:aprobar");
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("VAC-MOTIVO-REQUERIDO");
    const destinatario = await registro.rechazar(actor, solicitud, limpio);
    await avisar(correo, destinatario, "RECHAZADA", limpio);
  };
}

export interface ResultadoResolucionVacacionesMcp {
  readonly solicitudId: number;
  readonly empleadoId: EmpleadoId;
  readonly estado: string;
  readonly advertencia: string | null;
  readonly repetida: boolean;
}

export interface ResultadoResolucionVacacionesMcpInterno extends ResultadoResolucionVacacionesMcp {
  readonly destinatario: DestinatarioSolicitudVacaciones | null;
}

export interface RegistroResolucionVacacionesMcp {
  resolverMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
    aprobar: boolean, motivo: string | null, evaluar: EvaluarCoberturaSolicitud,
  ): Promise<ResultadoResolucionVacacionesMcpInterno>;
}

/** TK-89 · UC-25 por MCP: la advertencia se calcula en la tx; el correo va después del commit y no en replay. */
export function crearAprobarSolicitudVacacionesMcp(
  registro: RegistroResolucionVacacionesMcp,
  correo?: ProveedorCorreoVacaciones,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
  ): Promise<ResultadoResolucionVacacionesMcp> => {
    exigirPermiso(actor, "vacaciones:aprobar");
    const resultado = await registro.resolverMcp(
      actor, sello, solicitud, true, null, evaluarCoberturaSolicitud,
    );
    if (!resultado.repetida) await avisar(correo, resultado.destinatario, "APROBADA");
    const { destinatario: _destinatario, ...publico } = resultado;
    return publico;
  };
}

/** TK-89 · UC-25 por MCP: rechazar exige motivo y avisa solo en la primera ejecución. */
export function crearRechazarSolicitudVacacionesMcp(
  registro: RegistroResolucionVacacionesMcp,
  correo?: ProveedorCorreoVacaciones,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId, motivo: string,
  ): Promise<ResultadoResolucionVacacionesMcp> => {
    exigirPermiso(actor, "vacaciones:aprobar");
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("VAC-MOTIVO-REQUERIDO");
    const resultado = await registro.resolverMcp(
      actor, sello, solicitud, false, limpio, evaluarCoberturaSolicitud,
    );
    if (!resultado.repetida) await avisar(correo, resultado.destinatario, "RECHAZADA", limpio);
    const { destinatario: _destinatario, ...publico } = resultado;
    return publico;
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

export interface ResultadoCancelacionVacacionesMcp {
  readonly id: number;
  readonly empleadoId: EmpleadoId;
  readonly estado: string;
  readonly repetida: boolean;
}

/** TK-89 · UC-26 por MCP: misma autorización y reclamo atómico en la base. */
export function crearCancelarSolicitudVacacionesMcp(registro: {
  cancelarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
    comentario: string | null,
  ): Promise<ResultadoCancelacionVacacionesMcp>;
}) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
    comentario: string | null,
  ): Promise<ResultadoCancelacionVacacionesMcp> => {
    exigirPermiso(actor, "vacaciones:solicitar");
    return registro.cancelarMcp(actor, sello, solicitud, comentario?.trim() ? comentario.trim() : null);
  };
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
