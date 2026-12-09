import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/**
 * UC-23. Calcula los saldos de un período vacacional para todos los empleados
 * que trabajaron en él. La escritura queda a cargo del registro, que garantiza
 * un único saldo por empleado y período y no recalcula los que ya tienen
 * solicitudes aprobadas (RN-VAC-12).
 */
export function crearCalcularSaldosVacaciones(registro: {
  calcular(actor: ContextoUsuario, periodo: number): Promise<void>;
}) {
  return async (actor: ContextoUsuario, periodo: number) => {
    exigirPermiso(actor, "vacaciones:administrar");
    await registro.calcular(actor, periodo);
  };
}
