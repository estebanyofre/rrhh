import { DomainError } from "@/domain/shared/DomainError";

/** Seguimiento de un artículo: por cantidad o por unidad identificada (RN-EQU-04). */
export type SeguimientoArticulo = "CANTIDAD" | "UNIDAD";

/** Unidad de medida de una existencia: ropa en unidades, calzado en pares (RN-EQU-01). */
export type UnidadMedida = "UNIDADES" | "PARES";

export type TipoEntrega = "INICIAL" | "RENOVACION_PROGRAMADA" | "REEMPLAZO_ANTICIPADO";

export type EstadoDevolucion = "APTA" | "DANADA" | "PERDIDA_ROBO";

function esFechaISO(valor: string): boolean {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!coincidencia) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

/**
 * RN-EQU-08: suma meses calendario a una fecha ISO. Cuando el mes destino no
 * tiene el día original, usa su último día válido (31/01 + 1 mes = 28/02).
 */
export function sumarMeses(fechaISO: string, meses: number): string {
  if (!esFechaISO(fechaISO)) throw new DomainError("EQU-FECHA-INVALIDA", { fecha: fechaISO });
  if (!Number.isInteger(meses) || meses < 0) throw new DomainError("EQU-PLAZO-INVALIDO", { meses });
  const [anio = 0, mes = 1, dia = 1] = fechaISO.split("-").map(Number);
  const total = (mes - 1) + meses;
  const anioDestino = anio + Math.floor(total / 12);
  const mesDestino = (total % 12) + 1;
  const ultimoDia = new Date(Date.UTC(anioDestino, mesDestino, 0)).getUTCDate();
  const diaDestino = Math.min(dia, ultimoDia);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${anioDestino}-${pad(mesDestino)}-${pad(diaDestino)}`;
}

export interface LineaParaRenovacion {
  readonly tipo: TipoEntrega;
  readonly fechaEntrega: string;
  readonly renovacionMeses: number | null;
  readonly reiniciaPlazo: boolean;
  /** Próxima renovación vigente antes de esta entrega, si había una. */
  readonly proximaAnterior: string | null;
}

/**
 * RN-EQU-08 y RN-EQU-09: fecha de renovación resultante de una línea.
 * Sin plazo no hay renovación. El reemplazo anticipado conserva la anterior
 * salvo reinicio explícito, que calcula desde su fecha efectiva.
 */
export function proximaRenovacionResultante(linea: LineaParaRenovacion): string | null {
  if (linea.renovacionMeses === null) return null;
  if (linea.tipo === "REEMPLAZO_ANTICIPADO" && !linea.reiniciaPlazo && linea.proximaAnterior) {
    return linea.proximaAnterior;
  }
  return sumarMeses(linea.fechaEntrega, linea.renovacionMeses);
}

/** RN-EQU-05: lo entregado menos lo devuelto en cualquier estado. */
export function pendienteDevolver(cantidadEntregada: number, cantidadesDevueltas: readonly number[]): number {
  const devuelto = cantidadesDevueltas.reduce((total, cantidad) => total + cantidad, 0);
  return Math.max(0, cantidadEntregada - devuelto);
}

/** RN-EQU-02 y RN-EQU-09: validaciones puras de una línea de entrega. */
export function validarLineaEntrega(linea: {
  readonly cantidad: number;
  readonly tipo: TipoEntrega;
  readonly motivo?: string | null;
}): void {
  if (!Number.isInteger(linea.cantidad) || linea.cantidad <= 0) {
    throw new DomainError("EQU-CANTIDAD-INVALIDA", { cantidad: linea.cantidad });
  }
  if (linea.tipo === "REEMPLAZO_ANTICIPADO" && !linea.motivo?.trim()) {
    throw new DomainError("EQU-REEMPLAZO-SIN-MOTIVO");
  }
}
