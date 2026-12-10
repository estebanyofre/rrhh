import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { esFechaISO, type VigenciaHorario } from "@/domain/personal/Horario";
import { calcularJornadasProgramadas, type JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * UC-41 (vista previa): jornadas programadas por fecha para revisar antes de
 * guardar o para mostrar en el legajo. El cálculo es del dominio puro; acá se
 * verifican permisos y fechas y se piden los datos del legajo. Nulo: legajo
 * inexistente o fuera de alcance.
 */
export type DatosHorarioLegajo = {
  readonly fechaIngreso: string;
  readonly fechaEgreso: string | null;
  readonly horarios: readonly VigenciaHorario[];
};

export function crearPrevisualizarJornadas(lector: {
  datosParaCalcular(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<DatosHorarioLegajo | null>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, desde: string, hasta: string): Promise<JornadaFecha[] | null> => {
    exigirPermiso(actor, "personal:leer");
    if (!esFechaISO(desde) || !esFechaISO(hasta) || desde > hasta) {
      throw new DomainError("HOR-FECHA-INVALIDA", { desde, hasta });
    }
    const datos = await lector.datosParaCalcular(actor, empleadoId);
    if (!datos) return null;
    return calcularJornadasProgramadas({ ...datos, desde, hasta });
  };
}

/**
 * Vista previa de una definición que todavía no se guardó (el editor la
 * muestra antes de guardar). La definición convive con las vigencias ya
 * guardadas: para las fechas que cubre, prevalece por ser la más nueva.
 */
export function crearPrevisualizarDefinicion(lector: {
  datosParaCalcular(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<DatosHorarioLegajo | null>;
}) {
  return async (
    actor: ContextoUsuario,
    empleadoId: EmpleadoId,
    definicion: VigenciaHorario,
    desde: string,
    hasta: string,
  ): Promise<JornadaFecha[] | null> => {
    exigirPermiso(actor, "personal:leer");
    if (!esFechaISO(desde) || !esFechaISO(hasta) || desde > hasta) {
      throw new DomainError("HOR-FECHA-INVALIDA", { desde, hasta });
    }
    const datos = await lector.datosParaCalcular(actor, empleadoId);
    if (!datos) return null;
    return calcularJornadasProgramadas({
      fechaIngreso: datos.fechaIngreso,
      fechaEgreso: datos.fechaEgreso,
      // La definición sin guardar va última: a igual fecha de inicio, es la más nueva.
      horarios: [...datos.horarios, definicion],
      desde,
      hasta,
    });
  };
}
