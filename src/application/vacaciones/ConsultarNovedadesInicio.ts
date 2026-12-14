import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/** TK-71 · UC-84 (RN-VAC-18): novedad verificable de inicio de goce (art. 155). */
export interface NovedadInicioVacaciones {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly anioPeriodo: number;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
}

export interface RangoNovedadesInicio {
  readonly desde: string;
  readonly hasta: string;
}

export function crearConsultarNovedadesInicio(lector: {
  consultarNovedadesInicio(
    actor: ContextoUsuario, rango: RangoNovedadesInicio,
  ): Promise<readonly NovedadInicioVacaciones[]>;
}) {
  return async (actor: ContextoUsuario, rango: RangoNovedadesInicio) => {
    exigirPermiso(actor, "vacaciones:administrar");
    return lector.consultarNovedadesInicio(actor, rango);
  };
}
