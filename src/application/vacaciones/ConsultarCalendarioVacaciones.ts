import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";

export interface SolicitudCalendarioVista {
  readonly id: number;
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
  readonly estado: string;
  readonly anioPeriodo: number;
}

export interface DiaAusenciasVista {
  readonly fecha: string;
  readonly cantidad: number;
}

export interface CalendarioVacacionesVista {
  readonly solicitudes: readonly SolicitudCalendarioVista[];
  readonly ausenciasPorDia: readonly DiaAusenciasVista[];
}

/** UC-27. Un rango de calendario solo es válido dentro de un trimestre. */
export function crearConsultarCalendarioVacaciones(lector: {
  consultarCalendario(actor: ContextoUsuario, desde: string, hasta: string, unidadId: IdDe<"UnidadNegocio"> | null): Promise<CalendarioVacacionesVista | null>;
}) {
  return async (
    actor: ContextoUsuario, desde: string, hasta: string, unidadId: IdDe<"UnidadNegocio"> | null,
  ): Promise<CalendarioVacacionesVista | null> => {
    exigirPermiso(actor, "vacaciones:leer");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || hasta < desde) {
      throw new DomainError("VAC-FECHAS-INVALIDAS");
    }
    return lector.consultarCalendario(actor, desde, hasta, unidadId);
  };
}
