import type { EmpleadoId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";

/**
 * M3.1 (UC-44 · RN-VAC-13 a RN-VAC-16, ADR 0012): grupos de cobertura
 * armados manualmente y evaluación pura de la advertencia de cobertura.
 * La advertencia nunca bloquea: se muestra al elegir fechas (UC-24) y se
 * vuelve a calcular al aprobar, en la misma transacción que la decisión
 * (UC-25), serializando los grupos afectados.
 */

export type GrupoCobertura = {
  readonly nombre: string;
  /** Integrantes disponibles mínimos por jornada programada. */
  readonly minimo: number;
  readonly integrantes: readonly EmpleadoId[];
};

export type RangoVacaciones = {
  readonly empleadoId: EmpleadoId;
  readonly fechaDesde: string;
  readonly fechaHasta: string;
};

export type EntradaCobertura = {
  readonly grupo: GrupoCobertura;
  readonly desde: string;
  readonly hasta: string;
  /** Fechas con jornada programada (minutos > 0) de cada integrante, dentro del rango. */
  readonly jornadasPorIntegrante: readonly { readonly empleadoId: EmpleadoId; readonly fechas: readonly string[] }[];
  /** Vacaciones aprobadas de integrantes que tocan el rango (sin incluir la solicitud evaluada). */
  readonly aprobadas: readonly RangoVacaciones[];
  /** Solicitudes pendientes de integrantes que tocan el rango. */
  readonly pendientes: readonly RangoVacaciones[];
  /** Empleado de la solicitud que se evalúa. Si no es integrante, no afecta la cobertura. */
  readonly solicitante: EmpleadoId;
};

export type AdvertenciaCobertura = {
  readonly grupo: string;
  readonly minimo: number;
  /** Fechas con jornada que quedarían por debajo del mínimo (RN-VAC-14). */
  readonly fechasBajoMinimo: readonly string[];
  /** Disponibles mínimos en esas fechas. */
  readonly disponiblesMinimos: number;
  /** Fechas con jornada cubiertas por solicitudes pendientes de integrantes (solo advierten). */
  readonly fechasConPendientes: readonly string[];
};

const MS_POR_DIA = 86_400_000;
const regexFechaISO = /^\d{4}-\d{2}-\d{2}$/;

/** RN-VAC-13: valida nombre, cobertura mínima e integrantes sin duplicar. */
export function validarGrupoCobertura(datos: GrupoCobertura): GrupoCobertura {
  const nombre = datos.nombre.trim();
  if (nombre === "") throw new DomainError("VAC-GRUPO-NOMBRE-REQUERIDO");
  if (!Number.isInteger(datos.minimo) || datos.minimo < 1 || datos.minimo > 99) {
    throw new DomainError("VAC-GRUPO-MINIMO-INVALIDO", { minimo: datos.minimo });
  }
  const unicos = new Set<EmpleadoId>();
  for (const integrante of datos.integrantes) {
    if (unicos.has(integrante)) throw new DomainError("VAC-GRUPO-INTEGRANTES-DUPLICADOS");
    unicos.add(integrante);
  }
  if (unicos.size === 0) throw new DomainError("VAC-GRUPO-INTEGRANTES-VACIOS");
  return { nombre, minimo: datos.minimo, integrantes: [...unicos] };
}

/**
 * RN-VAC-14: por cada fecha del rango inclusivo con jornada programada,
 * disponibles = integrantes − integrantes en vacaciones aprobadas (con
 * jornada ese día). La solicitud evaluada hace no disponible a su empleado si
 * es integrante. RN-VAC-15: las pendientes de integrantes solo advierten, por
 * fecha con jornada; nunca bloquean.
 */
export function evaluarCobertura(datos: EntradaCobertura): AdvertenciaCobertura {
  const { grupo } = datos;
  const fechas: string[] = [];
  const [anioDesde = 0, mesDesde = 1, diaDesde = 1] = datos.desde.split("-").map(Number);
  const [anioHasta = 0, mesHasta = 1, diaHasta = 1] = datos.hasta.split("-").map(Number);
  const inicio = Date.UTC(anioDesde, mesDesde - 1, diaDesde);
  const fin = Date.UTC(anioHasta, mesHasta - 1, diaHasta);
  for (let instante = inicio; instante <= fin; instante += MS_POR_DIA) {
    fechas.push(new Date(instante).toISOString().slice(0, 10));
  }

  const fechasPorIntegrante = new Map<EmpleadoId, ReadonlySet<string>>(
    datos.jornadasPorIntegrante.map((jornadas) => [jornadas.empleadoId, new Set(jornadas.fechas)]),
  );
  const jornadasDe = (integrante: EmpleadoId): ReadonlySet<string> =>
    fechasPorIntegrante.get(integrante) ?? new Set<string>();


  const fechasBajoMinimo: string[] = [];
  let disponiblesMinimos = grupo.integrantes.length;
  const fechasConPendientes: string[] = [];

  for (const fecha of fechas) {
    const hayJornada = grupo.integrantes.some((integrante) => jornadasDe(integrante).has(fecha));
    if (!hayJornada) continue;

    let noDisponibles = 0;
    for (const integrante of grupo.integrantes) {
      const jornada = jornadasDe(integrante).has(fecha);
      const aprobado = datos.aprobadas.some(
        (rango) => rango.empleadoId === integrante
          && fecha >= rango.fechaDesde && fecha <= rango.fechaHasta && jornada);
      const solicitanteFuera = datos.solicitante === integrante
        && fecha >= datos.desde && fecha <= datos.hasta && jornada;
      if (jornada && (aprobado || solicitanteFuera)) noDisponibles++;
    }
    const disponibles = grupo.integrantes.length - noDisponibles;

    // RN-VAC-15: cualquier fecha con jornada por debajo del mínimo advierte
    // (sin bloquear); la solicitud evaluada cuenta como no disponible si el
    // solicitante es integrante, y también los aprobados del grupo.
    if (disponibles < grupo.minimo) {
      fechasBajoMinimo.push(fecha);
      disponiblesMinimos = Math.min(disponiblesMinimos, disponibles);
    }

    const pendienteCubre = datos.pendientes.some(
      (rango) => fecha >= rango.fechaDesde && fecha <= rango.fechaHasta
        && grupo.integrantes.includes(rango.empleadoId)
        && jornadasDe(rango.empleadoId).has(fecha));
    if (pendienteCubre) fechasConPendientes.push(fecha);
  }

  return {
    grupo: grupo.nombre,
    minimo: grupo.minimo,
    fechasBajoMinimo,
    disponiblesMinimos: fechasBajoMinimo.length > 0 ? disponiblesMinimos : grupo.integrantes.length,
    fechasConPendientes,
  };
}
