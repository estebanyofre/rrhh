import { exigirEmpresaActiva, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * TK-88: conservación manual de documentación laboral. No hay vencimiento
 * automático: ADMIN o RRHH de la empresa activa registra y levanta el
 * bloqueo con motivo; las copias quedan fuera de la aplicación.
 */
export type TipoDocumentoConservacion = "LEGAJO" | "CERTIFICADO";

export interface BloqueoConservacionDocumento {
  readonly id: number;
  readonly tipo: TipoDocumentoConservacion;
  readonly documentoId: number;
  readonly empleadoId: EmpleadoId;
  readonly documentoNombre: string;
  readonly motivo: string;
  readonly creadoEn: Date;
  readonly levantadoEn: Date | null;
  readonly motivoLevantamiento: string | null;
}

export type TipoSolicitudTitularDocumento = "ACCESO" | "RECTIFICACION" | "SUPRESION";

export interface SolicitudTitularDocumento {
  readonly id: number;
  readonly empleadoId: EmpleadoId;
  readonly solicitante: string;
  readonly tipo: TipoSolicitudTitularDocumento;
  readonly documentoTipo: TipoDocumentoConservacion | null;
  readonly documentoId: number | null;
  readonly estado: "PENDIENTE" | "ATENDIDA";
  readonly creadaEn: Date;
  readonly atendidaEn: Date | null;
}

export interface RegistroConservacionDocumentos {
  registrarBloqueo(
    actor: ContextoUsuario, tipo: TipoDocumentoConservacion, documentoId: number, motivo: string,
  ): Promise<number>;
  levantarBloqueo(actor: ContextoUsuario, bloqueoId: number, motivo: string): Promise<void>;
  listarBloqueos(actor: ContextoUsuario): Promise<readonly BloqueoConservacionDocumento[]>;
}

export interface RegistroSolicitudesTitularesDocumentos {
  crearSolicitud(
    actor: ContextoUsuario, tipo: TipoSolicitudTitularDocumento,
    documentoTipo: TipoDocumentoConservacion | null, documentoId: number | null,
  ): Promise<number>;
  listarSolicitudes(actor: ContextoUsuario): Promise<readonly SolicitudTitularDocumento[]>;
  atenderSolicitud(actor: ContextoUsuario, solicitudId: number): Promise<void>;
}

function exigirGestorConservacion(actor: ContextoUsuario): void {
  exigirEmpresaActiva(actor);
  if (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") {
    throw new DomainError("AUT-SIN-PERMISO", { usuarioId: actor.id });
  }
}

function motivoValido(motivo: string): string {
  const limpio = motivo.trim();
  if (!limpio || limpio.length > 500) throw new DomainError("DOC-CONSERVACION-MOTIVO-REQUERIDO");
  return limpio;
}

export function crearRegistrarBloqueoConservacion(registro: RegistroConservacionDocumentos) {
  return async (
    actor: ContextoUsuario, tipo: TipoDocumentoConservacion, documentoId: number, motivo: string,
  ): Promise<number> => {
    exigirGestorConservacion(actor);
    exigirPermiso(actor, tipo === "LEGAJO" ? "personal:escribir" : "disciplina:leer");
    return registro.registrarBloqueo(actor, tipo, documentoId, motivoValido(motivo));
  };
}

export function crearLevantarBloqueoConservacion(registro: RegistroConservacionDocumentos) {
  return async (actor: ContextoUsuario, bloqueoId: number, motivo: string): Promise<void> => {
    exigirGestorConservacion(actor);
    await registro.levantarBloqueo(actor, bloqueoId, motivoValido(motivo));
  };
}

export function crearListarBloqueosConservacion(registro: RegistroConservacionDocumentos) {
  return async (actor: ContextoUsuario): Promise<readonly BloqueoConservacionDocumento[]> => {
    exigirGestorConservacion(actor);
    return registro.listarBloqueos(actor);
  };
}

export function crearSolicitudTitularDocumento(registro: RegistroSolicitudesTitularesDocumentos) {
  return async (
    actor: ContextoUsuario, tipo: TipoSolicitudTitularDocumento,
    documentoTipo: TipoDocumentoConservacion | null, documentoId: number | null,
  ): Promise<number> => {
    exigirPermiso(actor, "personal:leer");
    if (!actor.empleadoId) throw new DomainError("AUT-FUERA-DE-ALCANCE", { usuarioId: actor.id });
    if ((documentoTipo === null) !== (documentoId === null)) {
      throw new DomainError("DOC-SOLICITUD-INVALIDA");
    }
    return registro.crearSolicitud(actor, tipo, documentoTipo, documentoId);
  };
}

export function crearListarSolicitudesTitulares(registro: RegistroSolicitudesTitularesDocumentos) {
  return async (actor: ContextoUsuario): Promise<readonly SolicitudTitularDocumento[]> => {
    exigirEmpresaActiva(actor);
    return registro.listarSolicitudes(actor);
  };
}

export function crearAtenderSolicitudTitular(registro: RegistroSolicitudesTitularesDocumentos) {
  return async (actor: ContextoUsuario, solicitudId: number): Promise<void> => {
    exigirGestorConservacion(actor);
    await registro.atenderSolicitud(actor, solicitudId);
  };
}
