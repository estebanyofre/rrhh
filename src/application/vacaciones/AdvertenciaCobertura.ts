import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { evaluarCobertura, type AdvertenciaCobertura } from "@/domain/vacaciones/CoberturaVacacional";
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * M3.1 (RN-VAC-14/15): la advertencia de cobertura se calcula dentro de la
 * transacción de la solicitud o aprobación (el registro le pasa los datos
 * crudos leídos con los grupos bloqueados) y se presenta como texto no
 * bloqueante. Sin datos de empleados fuera del alcance del actor: solo ids,
 * fechas, grupo, disponibles y mínimo.
 */

export type EvaluarCoberturaSolicitud = (datos: DatosCoberturaSolicitud) => readonly AdvertenciaCobertura[];

export type DatosCoberturaSolicitud = {
  readonly solicitante: EmpleadoId;
  readonly desde: string;
  readonly hasta: string;
  readonly grupos: readonly { readonly nombre: string; readonly minimo: number; readonly integrantes: readonly EmpleadoId[] }[];
  readonly horariosPorIntegrante: readonly { readonly empleadoId: EmpleadoId; readonly vigencias: readonly VigenciaHorario[] }[];
  readonly aprobadas: readonly { readonly empleadoId: EmpleadoId; readonly fechaDesde: string; readonly fechaHasta: string }[];
  readonly pendientes: readonly { readonly empleadoId: EmpleadoId; readonly fechaDesde: string; readonly fechaHasta: string }[];
};

/** RN-VAC-14/15: evalúa cada grupo que contiene al solicitante. */
export function evaluarCoberturaSolicitud(datos: DatosCoberturaSolicitud): readonly AdvertenciaCobertura[] {
  return datos.grupos.map((grupo) => {
    const jornadasPorIntegrante = grupo.integrantes.map((integrante) => ({
      empleadoId: integrante,
      fechas: (datos.horariosPorIntegrante.find((h) => h.empleadoId === integrante)?.vigencias ?? [])
        .flatMap((vigencia) => calcularJornadasProgramadas({
          horarios: [vigencia],
          fechaIngreso: "1900-01-01",
          fechaEgreso: null,
          desde: datos.desde,
          hasta: datos.hasta,
        }))
        .filter((jornada) => jornada.minutos > 0)
        .map((jornada) => jornada.fecha),
    }));
    return evaluarCobertura({
      grupo,
      desde: datos.desde,
      hasta: datos.hasta,
      jornadasPorIntegrante,
      aprobadas: datos.aprobadas,
      pendientes: datos.pendientes,
      solicitante: datos.solicitante,
    });
  });
}

/** Mensaje no bloqueante para la pantalla (es-AR), o null sin advertencias. */
export function textoAdvertenciaCobertura(advertencias: readonly AdvertenciaCobertura[]): string | null {
  const conConflictos = advertencias.filter((a) => a.fechasBajoMinimo.length > 0);
  const conPendientes = advertencias.filter((a) => a.fechasConPendientes.length > 0 && !conConflictos.some((c) => c.grupo === a.grupo));
  const partes: string[] = [];
  for (const advertencia of conConflictos) {
    const fechas = advertencia.fechasBajoMinimo.map((fecha) => fecha.split("-").reverse().join("/")).join(", ");
    partes.push(
      `Cobertura del grupo ${advertencia.grupo}: los días ${fechas} quedarían ` +
      `${advertencia.disponiblesMinimos} de ${advertencia.minimo} disponibles (mínimo ${advertencia.minimo}).`,
    );
  }
  for (const advertencia of conPendientes) {
    const fechas = advertencia.fechasConPendientes.map((fecha) => fecha.split("-").reverse().join("/")).join(", ");
    partes.push(
      `El grupo ${advertencia.grupo} tiene solicitudes pendientes que coinciden el ${fechas}.`,
    );
  }
  return partes.length > 0 ? partes.join(" ") : null;
}

/**
 * UC-24 (M3.1 · RN-VAC-15): preview de la advertencia al elegir fechas, sin
 * guardar nada. El permiso y el alcance son los mismos de la solicitud.
 */
export function crearConsultarAdvertenciaCobertura(registro: {
  consultarAdvertencia(
    actor: ContextoUsuario, empleadoId: EmpleadoId, desde: string, hasta: string,
  ): Promise<string | null>;
}) {
  return async (
    actor: ContextoUsuario, empleadoId: EmpleadoId, desde: string, hasta: string,
  ): Promise<string | null> => {
    exigirPermiso(actor, "vacaciones:solicitar");
    if (actor.perfil === "EMPLEADO" && actor.empleadoId !== empleadoId) {
      throw new DomainError("AUT-FUERA-DE-ALCANCE", { empleadoId });
    }
    return registro.consultarAdvertencia(actor, empleadoId, desde, hasta);
  };
}
