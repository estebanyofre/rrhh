import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { LicenciaId } from "@/domain/shared/Ids";
import { puedeCancelarLicenciaPropia } from "@/domain/licencias/SolicitudLicencia";

/** RN-LIC-05 para la pantalla: la misma regla que valida la base al cancelar. */
export function puedeCancelarLicenciaEnVista(estado: string, hoy: string, fechaDesde: string): boolean {
  return puedeCancelarLicenciaPropia(estado, hoy, fechaDesde);
}

export type PestaniaRevisionLicencias = "pendientes" | "aprobadas" | "historial";

/**
 * Vista de revisión. Para JEFE_UNIDAD la base devuelve `motivo: null`
 * (solo datos operativos, RN-LIC-04); RRHH/ADMIN ven el motivo cargado.
 */
export interface LicenciaRevisionVista {
  readonly id: number;
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly unidad: string;
  readonly tipoNombre: string;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
  readonly estado: string;
  readonly certificadoPresentado: boolean;
  readonly motivo: string | null;
  readonly motivoRechazo: string | null;
}

/** UC-87 · RN-LIC-03: aprobar. La base revalida solapamiento y constancia de certificado. */
export function crearAprobarLicencia(registro: {
  aprobar(actor: ContextoUsuario, licencia: LicenciaId): Promise<void>;
}) {
  return async (actor: ContextoUsuario, licencia: LicenciaId): Promise<void> => {
    exigirPermiso(actor, "licencias:aprobar");
    await registro.aprobar(actor, licencia);
  };
}

/** UC-87 · RN-LIC-03: rechazar exige motivo. */
export function crearRechazarLicencia(registro: {
  rechazar(actor: ContextoUsuario, licencia: LicenciaId, motivo: string): Promise<void>;
}) {
  return async (actor: ContextoUsuario, licencia: LicenciaId, motivo: string): Promise<void> => {
    exigirPermiso(actor, "licencias:aprobar");
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("LIC-MOTIVO-REQUERIDO");
    await registro.rechazar(actor, licencia, limpio);
  };
}

/** UC-89 · RN-LIC-05: cancelar una solicitud propia o una carga autorizada. */
export function crearCancelarLicencia(registro: {
  cancelar(actor: ContextoUsuario, licencia: LicenciaId): Promise<void>;
}) {
  return async (actor: ContextoUsuario, licencia: LicenciaId): Promise<void> => {
    exigirPermiso(actor, "licencias:solicitar");
    await registro.cancelar(actor, licencia);
  };
}

/** UC-87: la cola de revisión según el alcance del actor (jefe: solo sus unidades, sin motivo). */
export function crearConsultarLicenciasRevision(lector: {
  consultarRevision(actor: ContextoUsuario, pestania: PestaniaRevisionLicencias): Promise<readonly LicenciaRevisionVista[]>;
}) {
  return async (actor: ContextoUsuario, pestania: PestaniaRevisionLicencias) => {
    exigirPermiso(actor, "licencias:aprobar");
    return lector.consultarRevision(actor, pestania);
  };
}

/** UC-86: las licencias del propio empleado. */
export function crearConsultarLicenciasPropias(lector: {
  consultarPropias(actor: ContextoUsuario): Promise<readonly LicenciaRevisionVista[]>;
}) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "licencias:leer");
    return lector.consultarPropias(actor);
  };
}
