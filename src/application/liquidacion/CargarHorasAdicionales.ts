import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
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
export interface RegistroHorasAdicionales {
  guardar(actor: ContextoUsuario, datos: HorasAdicionalesNuevas): Promise<void>;
}

export function crearCargarHorasAdicionales(registro: RegistroHorasAdicionales) {
  return async (actor: ContextoUsuario, datos: HorasAdicionalesNuevas): Promise<void> => {
    exigirPermiso(actor, "horas:cargar");
    // Valida fecha, modo, minutos/tramo y motivo antes de tocar la base.
    validarHorasAdicionales(datos);
    await registro.guardar(actor, datos);
  };
}
