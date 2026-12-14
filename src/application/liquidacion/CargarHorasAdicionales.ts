import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { validarHorasAdicionales, type HorasAdicionalesNuevas } from "@/domain/liquidacion/HorasAdicionales";

/**
 * UC-42: cargar horas adicionales de un empleado para una fecha, en minutos o
 * por tramo, con motivo (RN-HOR-11 y RN-HOR-12). El permiso `horas:cargar` lo
 * comparten RRHH, Jefe de unidad y Admin, como UC-29; el alcance de un jefe
 * (sus unidades) lo aplican la persistencia y RLS. La duplicación exacta por
 * reintento y el solape de tramos de una fecha los rechaza la base.
 *
 * Sin efecto monetario: la fórmula de pago es decisión pendiente de M2.3/M4.
 */
export interface ResultadoCargaHorasAdicionalesMcp {
  readonly id: number;
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly modo: HorasAdicionalesNuevas["modo"];
  readonly minutos: number | null;
  readonly tramo: HorasAdicionalesNuevas["tramo"];
  readonly repetida: boolean;
}

export interface RegistroHorasAdicionales {
  guardar(actor: ContextoUsuario, datos: HorasAdicionalesNuevas): Promise<void>;
}

export interface RegistroHorasAdicionalesMcp {
  guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: HorasAdicionalesNuevas,
  ): Promise<ResultadoCargaHorasAdicionalesMcp>;
}

export function crearCargarHorasAdicionales(registro: RegistroHorasAdicionales) {
  return async (actor: ContextoUsuario, datos: HorasAdicionalesNuevas): Promise<void> => {
    exigirPermiso(actor, "horas:cargar");
    // Valida fecha, modo, minutos/tramo y motivo antes de tocar la base.
    validarHorasAdicionales(datos);
    await registro.guardar(actor, datos);
  };
}

/** TK-89 · UC-42 por MCP: valida y normaliza antes del reclamo atómico. */
export function crearCargarHorasAdicionalesMcp(
  registro: Pick<RegistroHorasAdicionalesMcp, "guardarMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: HorasAdicionalesNuevas,
  ): Promise<ResultadoCargaHorasAdicionalesMcp> => {
    exigirPermiso(actor, "horas:cargar");
    return registro.guardarMcp(actor, sello, validarHorasAdicionales(datos));
  };
}
