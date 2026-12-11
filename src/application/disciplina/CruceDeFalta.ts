import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { cruzarFaltaConJornada, type CruceFaltaJornada, type DatosFaltaParaCruce } from "@/domain/disciplina/FaltaContraJornada";
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import type { IdDe } from "@/domain/shared/Ids";

/**
 * UC-19 (M2.2): cruce de una falta con la jornada programada de cada fecha
 * (RN-FAL-11 a RN-FAL-13) para la pantalla de la falta. Lo consulta quien
 * puede revisar faltas (`faltas:revisar`); las jornadas salen del dominio de
 * horarios con la vigencia, las excepciones y las fechas activas del legajo.
 * Justificar o borrar la falta cambia el resultado: el cruce siempre se
 * recalcula con el estado y la condición guardada vigentes.
 */
export type DatosFaltaYLegajo = {
  readonly falta: DatosFaltaParaCruce;
  readonly legajo: {
    readonly fechaIngreso: string;
    readonly fechaEgreso: string | null;
    readonly horarios: readonly import("@/domain/personal/Horario").VigenciaHorario[];
  };
};

export function crearCruceDeFalta(lector: {
  datosParaCruce(actor: ContextoUsuario, faltaId: IdDe<"Falta">): Promise<DatosFaltaYLegajo | null>;
}) {
  return async (actor: ContextoUsuario, faltaId: IdDe<"Falta">): Promise<CruceFaltaJornada | null> => {
    exigirPermiso(actor, "faltas:revisar");
    const datos = await lector.datosParaCruce(actor, faltaId);
    if (!datos) return null;
    const jornadas = calcularJornadasProgramadas({
      horarios: datos.legajo.horarios,
      fechaIngreso: datos.legajo.fechaIngreso,
      fechaEgreso: datos.legajo.fechaEgreso,
      desde: datos.falta.fechaDesde,
      hasta: datos.falta.fechaHasta,
    });
    return cruzarFaltaConJornada(datos.falta, jornadas);
  };
}
