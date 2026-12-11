import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { ExcepcionHorario, ReglaMensual, ReglaSemanal } from "@/domain/personal/Horario";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * UC-41 (consulta): las vigencias de horario de un legajo, con sus reglas y
 * excepciones. Quien puede leer el legajo (`personal:leer`) puede ver el
 * horario. Un legajo sin horario configurado devuelve la vista con vigencias
 * vacía (RN-HOR-09). Nulo: legajo inexistente o fuera de alcance.
 */
export type VigenciaHorarioVista = {
  readonly id: number;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
  readonly semanasCiclo: number;
  readonly reglasSemanales: readonly ReglaSemanal[];
  readonly reglasMensuales: readonly ReglaMensual[];
  readonly excepciones: readonly ExcepcionHorario[];
  readonly motivo?: string | null;
};

export type HorarioLegajoVista = {
  readonly empleadoId: EmpleadoId;
  readonly legajo: string;
  readonly nombreCompleto: string;
  readonly vigencias: readonly VigenciaHorarioVista[];
};

export function crearConsultarHorario(lector: {
  consultar(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<HorarioLegajoVista | null>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId) => {
    exigirPermiso(actor, "personal:leer");
    return lector.consultar(actor, empleadoId);
  };
}
