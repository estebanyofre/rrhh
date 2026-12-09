import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { validarHorasTrabajadas } from "@/domain/liquidacion/HorasTrabajadas";

export interface EmpleadoHorarioVista {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly categoria: string;
  readonly horas: number | null;
  readonly observaciones: string | null;
}

/**
 * UC-29 · RN-LIQ-03. El registro garantiza una sola carga por empleado y
 * período (la recarga reemplaza) y el alcance: un jefe, solo su unidad.
 */
export function crearCargarHoras(registro: {
  cargar(actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, observaciones: string | null): Promise<void>;
}) {
  return async (
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, observaciones: string | null,
  ): Promise<void> => {
    exigirPermiso(actor, "horas:cargar");
    const validadas = validarHorasTrabajadas(horas);
    await registro.cargar(actor, empleadoId, anio, mes, validadas, observaciones?.trim() ? observaciones.trim() : null);
  };
}

/** UC-29. Empleados por hora del período con su carga actual, dentro del alcance. */
export function crearConsultarHorariosPeriodo(lector: {
  consultarPeriodo(actor: ContextoUsuario, anio: number, mes: number): Promise<readonly EmpleadoHorarioVista[]>;
}) {
  return async (actor: ContextoUsuario, anio: number, mes: number) => {
    exigirPermiso(actor, "horas:cargar");
    return lector.consultarPeriodo(actor, anio, mes);
  };
}
