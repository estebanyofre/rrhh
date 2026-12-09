import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export interface SaldoVacacionesVista {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
  readonly anioPeriodo: number;
  readonly diasCorresponden: number;
  readonly aniosAntiguedad: number;
  readonly diasTrabajados: number;
  readonly diasUsados: number;
  readonly diasPendientes: number;
  readonly calculadoEn: string;
}

/** UC-23. Consulta los saldos calculados de un período y sus días disponibles. */
export function crearConsultarSaldosVacaciones(lector: {
  consultar(actor: ContextoUsuario, periodo: number): Promise<readonly SaldoVacacionesVista[]>;
}) {
  return async (actor: ContextoUsuario, periodo: number) => {
    exigirPermiso(actor, "vacaciones:administrar");
    return lector.consultar(actor, periodo);
  };
}
