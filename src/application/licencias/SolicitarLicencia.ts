import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, TipoLicenciaId } from "@/domain/shared/Ids";
import { validarSolicitudLicencia } from "@/domain/licencias/SolicitudLicencia";

export interface DatosSolicitudLicencia {
  readonly empleadoId: EmpleadoId;
  readonly tipoLicenciaId: TipoLicenciaId;
  readonly desde: string;
  readonly hasta: string;
  /** Motivo libre del solicitante; en enfermedad nunca es el diagnóstico (RN-LIC-04). */
  readonly motivo: string | null;
  /** Constancia de certificado médico presentado (art. 210); la revisa RRHH al aprobar. */
  readonly certificadoPresentado: boolean;
}

export type OrigenSolicitudLicencia = "PROPIA" | "AUTORIZADA";

export interface RegistroSolicitudLicencia {
  solicitar(
    actor: ContextoUsuario,
    origen: OrigenSolicitudLicencia,
    datos: DatosSolicitudLicencia & { dias: number },
  ): Promise<void>;
}

function preparar(datos: DatosSolicitudLicencia, hoy: string): DatosSolicitudLicencia & { dias: number } {
  const dias = validarSolicitudLicencia({ desde: datos.desde, hasta: datos.hasta, hoy });
  const motivo = datos.motivo?.trim() ? datos.motivo.trim() : null;
  return { ...datos, motivo, dias };
}

/**
 * UC-86 · RN-LIC-02: la solicitud propia. EMPLEADO y JEFE_UNIDAD solo piden
 * para sí mismos; el solapamiento lo verifica la base en la misma escritura.
 */
export function crearSolicitarLicencia(registro: RegistroSolicitudLicencia, hoy: () => string) {
  return async (actor: ContextoUsuario, datos: DatosSolicitudLicencia): Promise<void> => {
    exigirPermiso(actor, "licencias:solicitar");
    if (
      (actor.perfil === "EMPLEADO" || actor.perfil === "JEFE_UNIDAD") &&
      actor.empleadoId !== datos.empleadoId
    ) {
      throw new DomainError("AUT-FUERA-DE-ALCANCE", { empleadoId: datos.empleadoId });
    }
    await registro.solicitar(actor, "PROPIA", preparar(datos, hoy()));
  };
}

/** UC-86 · RN-LIC-02: la carga autorizada de RRHH/ADMIN para otro empleado. */
export function crearCargarLicenciaAutorizada(registro: RegistroSolicitudLicencia, hoy: () => string) {
  return async (actor: ContextoUsuario, datos: DatosSolicitudLicencia): Promise<void> => {
    exigirPermiso(actor, "licencias:cargar");
    await registro.solicitar(actor, "AUTORIZADA", preparar(datos, hoy()));
  };
}
