import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { ModoHorasAdicionales, TramoHorasAdicionales } from "@/domain/liquidacion/HorasAdicionales";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * UC-42 (consulta): horas adicionales cargadas de un legajo, con fecha, modo,
 * minutos o tramo y motivo. Para quien puede cargar horas (`horas:cargar`):
 * RRHH y Admin ven toda la empresa; un jefe, su unidad (RLS). Nulo: legajo
 * inexistente o fuera de alcance. Sin efecto monetario y sin estado de
 * aprobación: eso queda para M2.3/M4.
 */
export type CargaHorasAdicionalesVista = {
  readonly id: number;
  readonly fecha: string;
  readonly modo: ModoHorasAdicionales;
  readonly minutos: number | null;
  readonly tramo: TramoHorasAdicionales | null;
  readonly motivo: string;
};

export type HorasAdicionalesVista = {
  readonly empleadoId: EmpleadoId;
  readonly legajo: string;
  readonly nombreCompleto: string;
  readonly cargas: readonly CargaHorasAdicionalesVista[];
};

export function crearConsultarHorasAdicionales(lector: {
  consultar(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<HorasAdicionalesVista | null>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId) => {
    exigirPermiso(actor, "horas:cargar");
    return lector.consultar(actor, empleadoId);
  };
}
