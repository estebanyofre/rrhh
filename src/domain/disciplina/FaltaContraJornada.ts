import type { JornadaFecha } from "@/domain/personal/JornadasProgramadas";

/**
 * M2.2 (UC-42 · RN-FAL-11 a RN-FAL-13): cruce puro entre una falta y las
 * jornadas programadas del legajo. Las jornadas ya vienen calculadas por el
 * dominio de horarios con la vigencia, las excepciones y las fechas activas
 * del legajo; acá solo se cruzan con el rango de la falta.
 *
 * Las faltas siguen siendo de día completo (M2.2, decisión del ticket): no se
 * agregan faltas parciales ni tardanzas; lo no trabajado dentro de los tramos
 * se registra como corrección de horas en M2.3.
 */

export type EstadoJustificacionDeFalta = "SIN_JUSTIFICAR" | "PENDIENTE_REVISION" | "JUSTIFICADA" | "RECHAZADA";

export type DatosFaltaParaCruce = {
  readonly faltaId: number;
  readonly fechaDesde: string;
  readonly fechaHasta: string;
  /** Condición guardada en la falta al registrarse (RN-FAL-04, ADR 0011). */
  readonly descuentaSueldo: boolean;
  readonly estadoJustificacion: EstadoJustificacionDeFalta;
};

export type FechaCruzada = {
  readonly fecha: string;
  /** Tramos que rigen el día; vacíos cuando los minutos vienen de un turno cruzado del día anterior. */
  readonly tramos: readonly { readonly desde: number; readonly hasta: number }[];
  /** Minutos programados atribuidos a la fecha (reparto de medianoche incluido, RN-HOR-03). */
  readonly minutos: number;
  /** Efecto en el sueldo de esa fecha según la condición guardada y el estado (RN-FAL-13). */
  readonly descuenta: boolean;
};

export type CruceFaltaJornada = {
  readonly faltaId: number;
  /** Fechas de la falta con jornada programada (días de trabajo afectados). */
  readonly diasDeTrabajo: readonly FechaCruzada[];
  /** Fechas de la falta sin jornada: no producen horas faltadas (RN-FAL-11). */
  readonly diasSinJornada: readonly string[];
  readonly minutosFaltados: number;
  /** Días de trabajo con efecto en el sueldo (RN-FAL-13). */
  readonly diasQueDescuentan: number;
  readonly minutosQueDescuentan: number;
};

/** La falta tiene efecto en el sueldo mientras no esté justificada (RN-FAL-04, ADR 0011). */
function descuentaSegunEstado(falta: DatosFaltaParaCruce): boolean {
  return falta.descuentaSueldo && falta.estadoJustificacion !== "JUSTIFICADA";
}

export function cruzarFaltaConJornada(
  falta: DatosFaltaParaCruce,
  jornadas: readonly JornadaFecha[],
): CruceFaltaJornada {
  const porFecha = new Map(jornadas.map((jornada) => [jornada.fecha, jornada]));
  const descuenta = descuentaSegunEstado(falta);

  const diasDeTrabajo: FechaCruzada[] = [];
  const diasSinJornada: string[] = [];

  // Se recorre el rango de la falta inclusive, en días calendario.
  const [anioDesde = 0, mesDesde = 1, diaDesde = 1] = falta.fechaDesde.split("-").map(Number);
  const [anioHasta = 0, mesHasta = 1, diaHasta = 1] = falta.fechaHasta.split("-").map(Number);
  const msPorDia = 86_400_000;
  const inicio = Date.UTC(anioDesde, mesDesde - 1, diaDesde);
  const fin = Date.UTC(anioHasta, mesHasta - 1, diaHasta);
  for (let instante = inicio; instante <= fin; instante += msPorDia) {
    const fecha = new Date(instante).toISOString().slice(0, 10);
    const jornada = porFecha.get(fecha);
    if (!jornada || (jornada.tramos.length === 0 && jornada.minutos === 0)) {
      // RN-FAL-11: una fecha sin jornada no produce horas faltadas. Una fecha
      // sin tramos propios pero con minutos heredados de un turno cruzado
      // (RN-HOR-03) sí es día de trabajo.
      diasSinJornada.push(fecha);
      continue;
    }
    diasDeTrabajo.push({
      fecha,
      tramos: jornada.tramos.map((tramo) => ({ ...tramo })),
      minutos: jornada.minutos,
      descuenta,
    });
  }

  const minutosFaltados = diasDeTrabajo.reduce((total, dia) => total + dia.minutos, 0);
  const diasQueDescuentan = descuenta ? diasDeTrabajo.length : 0;
  const minutosQueDescuentan = descuenta ? minutosFaltados : 0;
  return { faltaId: falta.faltaId, diasDeTrabajo, diasSinJornada, minutosFaltados, diasQueDescuentan, minutosQueDescuentan };
}
