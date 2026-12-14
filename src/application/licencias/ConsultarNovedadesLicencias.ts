import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export interface NovedadInicioLicenciaVista {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly tipoNombre: string;
  readonly desde: string;
  readonly hasta: string;
  readonly dias: number;
  readonly remunerada: boolean;
}

/** UC-88 · RN-LIC-06: licencias aprobadas que comienzan en un período, para novedades del estudio. */
export function crearConsultarNovedadesInicioLicencias(lector: {
  consultarNovedadesInicio(actor: ContextoUsuario, desde: string, hasta: string): Promise<readonly NovedadInicioLicenciaVista[]>;
}) {
  return async (actor: ContextoUsuario, desde: string, hasta: string) => {
    exigirPermiso(actor, "licencias:administrar");
    return lector.consultarNovedadesInicio(actor, desde, hasta);
  };
}
