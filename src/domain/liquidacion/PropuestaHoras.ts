import type { JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import type { TipoCalendario, TramoEfectivo } from "./CalendarioFeriados";
import { minutosConfirmadosAtribuidos } from "./PagoDiasEspeciales";

/**
 * M2.3 (UC-29 · RN-LIQ-26 a RN-LIQ-29): propuesta pura de horas trabajadas de
 * un empleado para un período, a partir de las jornadas del horario, las
 * faltas, las horas adicionales, las vacaciones aprobadas y los feriados.
 *
 * Es una estimación basada en el horario y los datos registrados: sin
 * fichadas, no acredita asistencia real. La entrada de estos importes a la
 * generación de planilla se define en M4.1/M4.2 y no se modela acá.
 *
 * TK-103 (ronda 2) · RN-LIQ-27: una fecha del calendario de la empresa
 * (feriado nacional o día no laborable) nunca es pagable por la jornada
 * normal: la jornada prevista no acredita trabajo. Sus pagables son los
 * minutos confirmados atribuidos a esa fecha (0 sin confirmación con
 * tramos), el calendario prevalece sobre vacaciones y faltas, y un adicional
 * de esa fecha tampoco acredita trabajo en la propuesta. Así la base horaria
 * no se paga dos veces junto al rubro de días especiales (RN-LIQ-52 a 54).
 * Las excepciones de horario que marcaban feriado sin día en el calendario
 * conservan su tratamiento anterior.
 */

/** Estado de la confirmación de un día del calendario a efectos de la propuesta. */
export type EstadoConfirmacionDiaPropuesta =
  | "CONFIRMADA_CON_TRABAJO"
  | "CONFIRMADA_SIN_TRABAJO"
  | "SIN_CONFIRMAR"
  | "NO_VISIBLE";

/** Un día del calendario de la empresa dentro del período, con su confirmación. */
export interface DiaCalendarioParaPropuesta {
  readonly fecha: string;
  readonly tipo: TipoCalendario;
  readonly pagaSiNoTrabaja?: boolean;
  readonly estadoConfirmacion: EstadoConfirmacionDiaPropuesta;
  readonly tramosConfirmados?: readonly TramoEfectivo[];
}

function motivoNoPagableCalendario(dia: DiaCalendarioParaPropuesta): string {
  if (dia.estadoConfirmacion === "NO_VISIBLE") {
    return dia.tipo === "FERIADO_NACIONAL"
      ? "Confirmación de feriado no visible"
      : "Confirmación del día no laborable no visible";
  }
  if (dia.estadoConfirmacion === "CONFIRMADA_CON_TRABAJO") {
    return dia.tipo === "FERIADO_NACIONAL"
      ? "FERIADO TRABAJADO: solo cuentan los tramos confirmados"
      : "DÍA NO LABORABLE TRABAJADO: solo cuentan los tramos confirmados";
  }
  if (dia.tipo === "DIA_NO_LABORABLE" && dia.pagaSiNoTrabaja !== true) {
    return "DÍA NO LABORABLE sin trabajo confirmado";
  }
  return dia.tipo === "FERIADO_NACIONAL"
    ? "FERIADO: se paga aparte"
    : "DÍA NO LABORABLE: se paga aparte";
}

export type EstadoJustificacionDeFalta = "SIN_JUSTIFICAR" | "PENDIENTE_REVISION" | "JUSTIFICADA" | "RECHAZADA";

export type FaltaParaHoras = {
  readonly fechaDesde: string;
  readonly fechaHasta: string;
  readonly descuentaSueldo: boolean;
  readonly estadoJustificacion: EstadoJustificacionDeFalta;
};

export type AdicionalParaHoras = {
  readonly fecha: string;
  readonly minutos: number | null;
  readonly tramo: { readonly desde: number; readonly hasta: number } | null;
};

export type VacacionesAprobadas = { readonly fechaDesde: string; readonly fechaHasta: string };

export type TipoRecargo = "HABIL" | "SABADO" | "DOMINGO" | "FERIADO";

export type RecargoVigente = { readonly tipo: TipoRecargo; readonly milesimas: number };

export type EntradaPropuestaHoras = {
  /** Jornadas ya calculadas por el dominio de horarios para el rango del período. */
  readonly jornadas: readonly JornadaFecha[];
  readonly faltas: readonly FaltaParaHoras[];
  readonly adicionales: readonly AdicionalParaHoras[];
  /** Vacaciones APROBADAS que tocan el período. */
  readonly vacaciones: readonly VacacionesAprobadas[];
  /** Fechas de excepciones sin jornada cargadas como feriados. */
  readonly feriados: readonly string[];
  /** Recargos vigentes con su tasa en milésimas de punto porcentual (50 % = 50000). */
  readonly recargos: readonly RecargoVigente[];
  /**
   * TK-103: días del calendario de la empresa en el período (ya resueltos con
   * su confirmación). Sin esta entrada la propuesta conserva el cálculo
   * anterior (solo excepciones de horario).
   */
  readonly diasCalendario?: readonly DiaCalendarioParaPropuesta[];
};

type FechaPropuestaMutable = {
  fecha: string;
  programados: number;
  pagables: number;
  motivoNoPagable: string | null;
  enVacaciones: boolean;
  esFeriado: boolean;
  adicionales: number;
  propuesta: number;
};

export type FechaPropuesta = {
  readonly fecha: string;
  readonly programados: number;
  /** Minutos pagables de la jornada: programados, salvo falta que descuenta. */
  readonly pagables: number;
  /** Por qué la fecha no es pagable; nulo si lo es. */
  readonly motivoNoPagable: string | null;
  readonly enVacaciones: boolean;
  readonly esFeriado: boolean;
  /** Minutos adicionales cargados para la fecha. */
  readonly adicionales: number;
  /** Minutos propuestos del día: pagables + adicionales. */
  readonly propuesta: number;
};

export type RecargoHoras = { readonly tipo: TipoRecargo; readonly horas: number };

export type PropuestaHorasEmpleado = {
  readonly fechas: readonly FechaPropuesta[];
  readonly minutosPagables: number;
  readonly minutosAdicionales: number;
  /** Horas decimales exactas (minutos ÷ 60, RN-LIQ-29). */
  readonly horasPagables: number;
  readonly horasAdicionales: number;
  readonly horasPropuestas: number;
  /** Horas adicionales por categoría de recargo (RN-LIQ-26). */
  readonly recargoHoras: readonly RecargoHoras[];
};

const MS_POR_DIA = 86_400_000;
const MINUTOS_DEL_DIA = 1440;
const MINUTO_UMBRAL_SABADO = 780; // 13:00

function diaDe(fecha: string): number {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return Math.floor(Date.UTC(anio, mes - 1, dia) / MS_POR_DIA);
}

function fechaDeDia(dia: number): string {
  return new Date(dia * MS_POR_DIA).toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado (getUTCDay). */
function diaDeSemanaJS(dia: number): number {
  return new Date(dia * MS_POR_DIA).getUTCDay();
}

function fechaEnRango(fecha: string, rango: { readonly fechaDesde: string; readonly fechaHasta: string }): boolean {
  return fecha >= rango.fechaDesde && fecha <= rango.fechaHasta;
}

/**
 * RN-LIQ-26 · Art. 201 LCT 20.744: domingo y feriado al 100 %, sábado desde
 * las 13:00 al 100 % y el resto —incluida la madrugada del sábado— al 50 %.
 * La clasificación es por fecha y minuto.
 */
export function tipoDeRecargo(
  fecha: string, minuto: number, feriados: readonly string[], enVacaciones: boolean,
): TipoRecargo {
  if (diaDeSemanaJS(diaDe(fecha)) === 0) return "DOMINGO";
  if (feriados.includes(fecha) || enVacaciones) return "FERIADO";
  if (diaDeSemanaJS(diaDe(fecha)) === 6 && minuto >= MINUTO_UMBRAL_SABADO) return "SABADO";
  return "HABIL";
}

/** Clase completa de la fecha, para cargas en minutos sin horario conocido. */
function claseDeFecha(fecha: string, feriados: readonly string[], enVacaciones: boolean): TipoRecargo {
  if (diaDeSemanaJS(diaDe(fecha)) === 0) return "DOMINGO";
  if (feriados.includes(fecha) || enVacaciones) return "FERIADO";
  if (diaDeSemanaJS(diaDe(fecha)) === 6) return "SABADO";
  return "HABIL";
}

/**
 * RN-LIQ-28 · RN-FAL-04: solo la falta justificada o de tipo sin descuento
 * mantiene horas pagables; pendiente e injustificada con descuento quitan las
 * horas de la fecha.
 */
function faltaQueDescuenta(fecha: string, faltas: readonly FaltaParaHoras[]): boolean {
  return faltas.some((falta) => fechaEnRango(fecha, falta)
    && falta.descuentaSueldo
    && falta.estadoJustificacion !== "JUSTIFICADA");
}

/** Suma los minutos de un tramo por fecha calendario (reparto de medianoche, RN-HOR-03). */
function minutosDeTramoPorFecha(
  fecha: string, tramo: { readonly desde: number; readonly hasta: number },
): readonly { readonly fecha: string; readonly minutos: number }[] {
  return tramo.hasta > tramo.desde
    ? [{ fecha, minutos: tramo.hasta - tramo.desde }]
    : [
      { fecha, minutos: MINUTOS_DEL_DIA - tramo.desde },
      { fecha: fechaDeDia(diaDe(fecha) + 1), minutos: tramo.hasta },
    ];
}

/** Suma los minutos de un tramo a la fecha que rige el tramo completo. */
function minutosDeTramoEnFecha(tramo: { readonly desde: number; readonly hasta: number }): number {
  return tramo.hasta > tramo.desde ? tramo.hasta - tramo.desde : MINUTOS_DEL_DIA - tramo.desde;
}

export function calcularPropuestaHoras(datos: EntradaPropuestaHoras): PropuestaHorasEmpleado {
  const fechas: FechaPropuestaMutable[] = [];
  const minutosPorRecargo = new Map<TipoRecargo, number>();
  const calendarioPorFecha = new Map(
    (datos.diasCalendario ?? []).map((dia) => [dia.fecha, dia]),
  );

  let minutosPagables = 0;
  let minutosAdicionales = 0;

  for (const jornada of datos.jornadas) {
    const fecha = jornada.fecha;
    const diaCalendario = calendarioPorFecha.get(fecha);
    const esFeriado = datos.feriados.includes(fecha) || diaCalendario?.tipo === "FERIADO_NACIONAL";
    const enVacaciones = datos.vacaciones.some((v) => fechaEnRango(fecha, v));
    const conFalta = faltaQueDescuenta(fecha, datos.faltas);

    // TK-103 (ronda 2): el calendario prevalece sobre la jornada normal, las
    // vacaciones y la falta: pagables = minutos confirmados atribuidos (0 sin
    // confirmación con tramos). Fuera del calendario, vacaciones aprobadas y
    // feriados por excepción mantienen la programación pagable (decisión
    // confirmada); la falta que descuenta quita las horas del día.
    const pagables = diaCalendario
      ? diaCalendario.estadoConfirmacion === "CONFIRMADA_CON_TRABAJO"
        ? minutosConfirmadosAtribuidos(diaCalendario.tramosConfirmados ?? [])
        : 0
      : conFalta ? 0 : jornada.minutos;
    minutosPagables += pagables;
    fechas.push({
      fecha,
      programados: jornada.minutos,
      pagables,
      motivoNoPagable: diaCalendario
        ? motivoNoPagableCalendario(diaCalendario)
        : conFalta ? `FALTA (${faltaQueDescuentaTexto(fecha, datos.faltas)})` : null,
      enVacaciones,
      esFeriado,
      adicionales: 0,
      propuesta: pagables,
    });
  }

  const objetivo = (fecha: string): FechaPropuestaMutable => {
    let buscada = fechas.find((f) => f.fecha === fecha);
    if (!buscada) {
      buscada = {
        fecha, programados: 0, pagables: 0, motivoNoPagable: null,
        enVacaciones: datos.vacaciones.some((v) => fechaEnRango(fecha, v)),
        esFeriado: datos.feriados.includes(fecha)
          || calendarioPorFecha.get(fecha)?.tipo === "FERIADO_NACIONAL",
        adicionales: 0, propuesta: 0,
      };
      fechas.push(buscada);
    }
    return buscada;
  };

  const sumaRecargo = (fecha: string, desde: number, minutos: number): void => {
    const fechaPropuesta = fechas.find((f) => f.fecha === fecha)!;
    const clase = claseDeFecha(fecha, datos.feriados, fechaPropuesta.enVacaciones);
    // Sábado: la franja antes de las 13:00 es hábil (RN-LIQ-26, por minuto);
    // el resto de los días toma la clase completa de la fecha.
    if (clase === "SABADO") {
      const desdeUmbral = Math.max(desde, MINUTO_UMBRAL_SABADO);
      const hastaUmbral = desde + minutos;
      if (hastaUmbral > MINUTO_UMBRAL_SABADO) {
        minutosPorRecargo.set("SABADO", (minutosPorRecargo.get("SABADO") ?? 0) + (hastaUmbral - desdeUmbral));
      }
      if (desde < MINUTO_UMBRAL_SABADO) {
        minutosPorRecargo.set("HABIL", (minutosPorRecargo.get("HABIL") ?? 0) + (Math.min(hastaUmbral, MINUTO_UMBRAL_SABADO) - desde));
      }
      return;
    }
    minutosPorRecargo.set(clase, (minutosPorRecargo.get(clase) ?? 0) + minutos);
  };

  for (const adicional of datos.adicionales) {
    const tramo = adicional.tramo;
    const porFecha: readonly { readonly fecha: string; readonly minutos: number }[] = tramo
      ? minutosDeTramoPorFecha(adicional.fecha, tramo)
      : [{ fecha: adicional.fecha, minutos: adicional.minutos ?? 0 }];

    for (const { fecha, minutos } of porFecha) {
      if (minutos <= 0) continue;
      // TK-103: en una fecha del calendario el trabajo lo acredita solo la
      // confirmación de UC-76; el adicional de esa fecha no suma a la propuesta.
      if (calendarioPorFecha.has(fecha)) continue;
      minutosAdicionales += minutos;
      const dia = objetivo(fecha);
      dia.adicionales += minutos;
      dia.propuesta += minutos;

      if (tramo && tramo.hasta <= tramo.desde) {
        // Tramo cruzado: la porción de madrugada del día siguiente se clasifica
        // minuto a minuto (sábado desde las 13 no alcanza a la madrugada).
        if (fecha === adicional.fecha) {
          sumaRecargo(fecha, tramo.desde, MINUTOS_DEL_DIA - tramo.desde);
        } else {
          sumaRecargo(fecha, 0, tramo.hasta);
        }
      } else if (tramo) {
        sumaRecargo(fecha, tramo.desde, minutosDeTramoEnFecha(tramo));
      } else {
        sumaRecargo(fecha, 0, minutos);
      }
    }
  }

  const horasDe = (minutos: number): number => minutos / 60;
  const recargoHoras = datos.recargos
    .map((recargo) => ({
      tipo: recargo.tipo,
      horas: horasDe(minutosPorRecargo.get(recargo.tipo) ?? 0),
    }))
    .filter((recargo) => recargo.horas > 0);

  const horasPagables = horasDe(minutosPagables);
  const horasAdicionales = horasDe(minutosAdicionales);

  return {
    fechas,
    minutosPagables,
    minutosAdicionales,
    horasPagables,
    horasAdicionales,
    horasPropuestas: horasPagables + horasAdicionales,
    recargoHoras,
  };
}

function faltaQueDescuentaTexto(fecha: string, faltas: readonly FaltaParaHoras[]): string {
  const falta = faltas.find((f) => fechaEnRango(fecha, f)
    && f.descuentaSueldo && f.estadoJustificacion !== "JUSTIFICADA");
  return falta ? falta.estadoJustificacion : "FALTA";
}
