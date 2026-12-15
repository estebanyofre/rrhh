import {
  calcularHorasExtra,
  type ConfiguracionHorasExtra,
  type MinutosEfectivosSinDetalle,
  type ResultadoHorasExtra,
  type TramoTrabajoEfectivo,
} from "@/domain/liquidacion/HorasExtra";
import type { RecargoVigente, TipoRecargo } from "@/domain/liquidacion/PropuestaHoras";
import type { JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import { DomainError } from "@/domain/shared/DomainError";

/**
 * TK-67 · Integración de las horas extra (RN-LIQ-26): construye el trabajo
 * efectivo desde las jornadas y los adicionales registrados, mapea la
 * configuración por categoría a la del cálculo, y resuelve cuánto va al
 * bruto de la planilla sin duplicar horas ya incluidas.
 *
 * Trabajo efectivo: los tramos de la jornada solo cuentan si la fecha se
 * trabajó —quedan fuera las vacaciones aprobadas y cualquier falta que
 * cubra la fecha, pagable o no (los minutos pagables no trabajados no
 * cuentan para el umbral)—; los adicionales cuentan siempre, con tramo o
 * en minutos sin detalle (solo los admite el criterio mensual).
 *
 * Pago en bruto: en modalidad mensual la jornada ya está dentro del
 * sueldo, pero el excedente se paga al valor hora (básico ÷ divisor) por
 * el importe completo del dominio. En modalidad horaria la carga
 * confirmada ya incluye esas horas al precio por hora, así que al bruto
 * va solo el recargo de cada tipo, redondeado half-up por tipo
 * (RN-LIQ-18), para no duplicar la base. El desglose por tipo
 * (`detalleBrutoPorRecargo`) suma exactamente el bruto y es lo que la
 * planilla congela, una fila por tipo.
 *
 * Días especiales confirmados (TK-103 · RN-LIQ-54): los tramos confirmados
 * por UC-76 en un feriado nacional o día no laborable quedan fuera del
 * trabajo efectivo de este cálculo. Su pago es el adicional de días
 * especiales; cobrar además el recargo FERIADO como hora extra pagaría dos
 * veces los mismos minutos. La vista nocturna de TK-68 ya excluía/reemplazaba
 * esos tramos en su serie efectiva; esta exclusión lleva la misma garantía al
 * cálculo que entra a la planilla (UC-74).
 *
 * Carga contradictoria: en horaria, si la carga confirmada o corregida
 * (en minutos) no alcanza el trabajo efectivo del detalle, el recargo no
 * se convalida (SIN_DETALLE/CARGA_INSUFICIENTE): pagar el premio por
 * horas que la propia carga dice que no se trabajaron duplicaría contra
 * la corrección. En mensual la carga no interviene en el bruto (sueldo
 * por días) y la guarda no aplica.
 */

export interface FaltaParaHorasExtra {
  readonly fechaDesde: string;
  readonly fechaHasta: string;
  /** Los llamadores pueden traerlos; el trabajo efectivo no los necesita. */
  readonly descuentaSueldo?: boolean;
  readonly estadoJustificacion?: string;
}

export interface AdicionalParaHorasExtra {
  readonly fecha: string;
  readonly minutos: number | null;
  readonly tramo: { readonly desde: number; readonly hasta: number } | null;
}

export interface TrabajoEfectivo {
  readonly tramos: readonly TramoTrabajoEfectivo[];
  readonly minutosSinDetalle: readonly MinutosEfectivosSinDetalle[];
}

function fechaEnRango(fecha: string, desde: string, hasta: string): boolean {
  return fecha >= desde && fecha <= hasta;
}

const MS_POR_DIA_EXCLUSION = 86_400_000;

function fechaSiguiente(fecha: string): string {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia) + MS_POR_DIA_EXCLUSION).toISOString().slice(0, 10);
}

/**
 * TK-103 · RN-LIQ-54: un tramo anclado en una fecha confirmada se excluye
 * entero (el pago de ese día es el adicional de días especiales, no el
 * recargo de horas extra); el que cruza medianoche hacia esa fecha se
 * trunca a las 24:00, como en la vista nocturna de TK-68.
 */
function tramoFueraDeConfirmados(
  fecha: string,
  tramo: { readonly desde: number; readonly hasta: number },
  confirmadas: ReadonlySet<string>,
): { fecha: string; desde: number; hasta: number } | null {
  if (confirmadas.has(fecha)) return null;
  if (tramo.hasta <= tramo.desde && confirmadas.has(fechaSiguiente(fecha))) {
    return tramo.desde < 1440 ? { fecha, desde: tramo.desde, hasta: 1440 } : null;
  }
  return { fecha, desde: tramo.desde, hasta: tramo.hasta };
}

export function construirTrabajoEfectivo(datos: {
  readonly jornadas: readonly JornadaFecha[];
  readonly faltas: readonly FaltaParaHorasExtra[];
  readonly vacaciones: readonly FaltaParaHorasExtra[];
  readonly adicionales: readonly AdicionalParaHorasExtra[];
  /**
   * TK-103 · RN-LIQ-54: fechas de días especiales (feriado nacional o día no
   * laborable) con tramos efectivamente confirmados por UC-76. Sus minutos
   * no computan trabajo efectivo de horas extra: ya se pagan con el
   * adicional de días especiales y cobrar también el recargo FERIADO los
   * pagaría dos veces.
   */
  readonly fechasConfirmadasConTrabajo?: readonly string[];
}): TrabajoEfectivo {
  const confirmadas = new Set(datos.fechasConfirmadasConTrabajo ?? []);
  const tramos: TramoTrabajoEfectivo[] = [];
  for (const jornada of datos.jornadas) {
    const enVacaciones = datos.vacaciones.some((rango) =>
      fechaEnRango(jornada.fecha, rango.fechaDesde, rango.fechaHasta));
    const conFalta = datos.faltas.some((falta) =>
      fechaEnRango(jornada.fecha, falta.fechaDesde, falta.fechaHasta));
    if (enVacaciones || conFalta) continue;
    for (const tramo of jornada.tramos) {
      const fuera = tramoFueraDeConfirmados(jornada.fecha, tramo, confirmadas);
      if (fuera) tramos.push(fuera);
    }
  }
  const minutosSinDetalle: MinutosEfectivosSinDetalle[] = [];
  for (const adicional of datos.adicionales) {
    if (adicional.tramo) {
      const fuera = tramoFueraDeConfirmados(adicional.fecha, adicional.tramo, confirmadas);
      if (fuera) tramos.push(fuera);
    } else if (adicional.minutos !== null && !confirmadas.has(adicional.fecha)) {
      minutosSinDetalle.push({ fecha: adicional.fecha, minutos: adicional.minutos });
    }
  }
  return { tramos, minutosSinDetalle };
}

export interface ConfiguracionCategoriaHorasExtra {
  readonly alcance: "DIARIO" | "MENSUAL";
  readonly umbralMinutos: number;
  readonly divisorHoras: number | null;
  readonly vigenteDesde: string;
}

/**
 * Mapea la configuración de la categoría (212000) a la del cálculo:
 * horaria → precio por hora (sin divisor); mensual → básico ÷ divisor.
 * Sin precio o sin divisor donde se exige, no hay configuración calculable.
 */
export function configuracionHorasExtraParaCalculo(datos: {
  readonly configuracion: ConfiguracionCategoriaHorasExtra;
  readonly modalidadCategoria: "MENSUAL" | "HORARIA";
  readonly precioCentavos: number | null;
}): ConfiguracionHorasExtra | null {
  const { configuracion, modalidadCategoria, precioCentavos } = datos;
  if (precioCentavos === null) return null;
  if (modalidadCategoria === "HORARIA") {
    return {
      criterio: configuracion.alcance,
      umbralMinutos: configuracion.umbralMinutos,
      base: { tipo: "POR_HORA", importePorHoraCentavos: precioCentavos },
    };
  }
  if (configuracion.divisorHoras === null) return null;
  return {
    criterio: configuracion.alcance,
    umbralMinutos: configuracion.umbralMinutos,
    base: {
      tipo: "MENSUAL_BASICO_DIVISOR",
      basicoMensualCentavos: precioCentavos,
      divisorHorasMensual: configuracion.divisorHoras,
    },
  };
}

export type CalculoHorasExtraEmpleado =
  | { readonly estado: "SIN_CONFIGURACION" }
  | {
      readonly estado: "SIN_DETALLE";
      readonly motivo: "SIN_HORARIO" | "DETALLE_INVALIDO" | "CARGA_INSUFICIENTE";
    }
  | {
      readonly estado: "OK";
      readonly modalidad: "MENSUAL" | "HORARIA";
      readonly resultado: ResultadoHorasExtra;
      /** Importe que entra al bruto: completo en mensual, solo el recargo en horaria. */
      readonly importeBrutoCentavos: number;
      /** Porción de ese importe por tipo de recargo; la suma es el bruto. */
      readonly detalleBrutoPorRecargo: readonly {
        readonly tipo: TipoRecargo;
        readonly minutosExtra: number;
        readonly horasExtra: number;
        readonly milesimas: number;
        readonly importeBrutoCentavos: number;
      }[];
    };

/** Redondeo half-up de un cociente de enteros, sin pasar por float. */
function redondearCocienteHalfUp(numerador: bigint, denominador: bigint): number {
  return Number((numerador * 2n + denominador) / (denominador * 2n));
}

const CODIGOS_SIN_DETALLE = new Set([
  "LIQ-HORAS-EXTRA-SIN-DETALLE",
  "LIQ-HORAS-EXTRA-RECARGO-FALTANTE",
  "LIQ-HORAS-EXTRA-RECARGO-INVALIDO",
  "LIQ-HORAS-EXTRA-SOLAPADA",
  "LIQ-HORAS-EXTRA-TRAMO-INVALIDO",
  "LIQ-HORAS-EXTRA-MINUTOS-INVALIDOS",
]);

export function calcularHorasExtraEmpleado(datos: {
  readonly configuracion: ConfiguracionHorasExtra | null;
  readonly modalidad: "MENSUAL" | "HORARIA";
  readonly tieneHorario: boolean;
  readonly jornadas: readonly JornadaFecha[];
  readonly faltas: readonly FaltaParaHorasExtra[];
  readonly vacaciones: readonly FaltaParaHorasExtra[];
  readonly adicionales: readonly AdicionalParaHorasExtra[];
  readonly feriados: readonly string[];
  readonly recargos: readonly RecargoVigente[];
  /**
   * Carga confirmada o corregida en minutos (solo la usa la modalidad
   * horaria); `null` cuando todavía no hay carga confirmada.
   */
  readonly cargaConfirmadaMinutos?: number | null;
  /** TK-103 · RN-LIQ-54: días especiales confirmados que no computan acá (ver construirTrabajoEfectivo). */
  readonly fechasConfirmadasConTrabajo?: readonly string[];
}): CalculoHorasExtraEmpleado {
  if (!datos.configuracion) return { estado: "SIN_CONFIGURACION" };
  // Sin horario no se conocen las jornadas: los adicionales solos no alcanzan
  // para clasificar el excedente contra el umbral; se pide el detalle.
  if (!datos.tieneHorario) return { estado: "SIN_DETALLE", motivo: "SIN_HORARIO" };
  const trabajo = construirTrabajoEfectivo({
    jornadas: datos.jornadas,
    faltas: datos.faltas,
    vacaciones: datos.vacaciones,
    adicionales: datos.adicionales,
    fechasConfirmadasConTrabajo: datos.fechasConfirmadasConTrabajo,
  });
  let resultado: ResultadoHorasExtra;
  try {
    resultado = calcularHorasExtra({
      configuracion: datos.configuracion,
      tramos: trabajo.tramos,
      minutosSinDetalle: trabajo.minutosSinDetalle,
      feriados: datos.feriados,
      recargos: datos.recargos,
    });
  } catch (error) {
    if (error instanceof DomainError && CODIGOS_SIN_DETALLE.has(error.codigo)) {
      return { estado: "SIN_DETALLE", motivo: "DETALLE_INVALIDO" };
    }
    throw error;
  }
  if (datos.modalidad === "MENSUAL") {
    return {
      estado: "OK",
      modalidad: datos.modalidad,
      resultado,
      importeBrutoCentavos: resultado.importeExtraCentavos,
      detalleBrutoPorRecargo: resultado.detallePorRecargo.map((detalle) => ({
        tipo: detalle.tipo,
        minutosExtra: detalle.minutosExtra,
        horasExtra: detalle.horasExtra,
        milesimas: detalle.milesimas,
        importeBrutoCentavos: detalle.importeCentavos,
      })),
    };
  }
  // Horaria: la carga ya paga la base de esas horas; va solo el recargo.
  // Si la carga confirmada/corregida no cubre el trabajo efectivo, las
  // cifras se contradicen y el recargo no se convalida.
  if (datos.cargaConfirmadaMinutos != null
    && datos.cargaConfirmadaMinutos < resultado.minutosEfectivos) {
    return { estado: "SIN_DETALLE", motivo: "CARGA_INSUFICIENTE" };
  }
  const base = datos.configuracion.base;
  const precioPorHora = base.tipo === "POR_HORA" ? base.importePorHoraCentavos : 0;
  const detalleBrutoPorRecargo = resultado.detallePorRecargo.map((detalle) => ({
    tipo: detalle.tipo,
    minutosExtra: detalle.minutosExtra,
    horasExtra: detalle.horasExtra,
    milesimas: detalle.milesimas,
    importeBrutoCentavos: redondearCocienteHalfUp(
      BigInt(precioPorHora) * BigInt(detalle.minutosExtra) * BigInt(detalle.milesimas),
      60n * 100000n,
    ),
  }));
  return {
    estado: "OK",
    modalidad: datos.modalidad,
    resultado,
    importeBrutoCentavos: detalleBrutoPorRecargo.reduce(
      (total, detalle) => total + detalle.importeBrutoCentavos, 0,
    ),
    detalleBrutoPorRecargo,
  };
}

const ADJETIVO_POR_TIPO: Readonly<Record<TipoRecargo, string>> = {
  HABIL: "hábiles",
  SABADO: "sábado",
  DOMINGO: "domingo",
  FERIADO: "feriado",
};

/** TK-103: el snapshot del pago de días especiales reutiliza este formato. */
export function textoHoras(horas: number): string {
  return Number.isInteger(horas) ? String(horas) : horas.toFixed(2).replace(/\.?0+$/, "");
}

/** Importe en pesos con formato es-AR, para el snapshot de la descripción. */
export function textoPesos(centavos: number): string {
  return `$ ${(centavos / 100).toLocaleString("es-AR", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  })}`;
}

/**
 * Conceptos sintéticos de etapa BRUTO (FIJOS), uno por tipo de recargo con
 * importe a pagar mayor que cero, con el mismo patrón que el presentismo:
 * cada detalle congelado en la línea es la fila que ven la vista, el Excel
 * (en su hoja de horas extra) y el recibo. La suma de los montos es el
 * bruto del cálculo: no se agrega nada dos veces. La fila lleva el orden
 * 32760+i, antes del presentismo (32767).
 *
 * El valor hora base va en la descripción porque la línea de concepto no
 * tiene un campo para él (base guarda la base de la etapa y la tasa va
 * nula en forma fija): así el ticket lo deja ver en la planilla y queda
 * congelado con la línea aunque después cambien el precio o el divisor.
 */
export function conceptosHorasExtraEtapa(
  calculo: Extract<CalculoHorasExtraEmpleado, { estado: "OK" }>,
  vigenciaDesde: string,
) {
  return calculo.detalleBrutoPorRecargo
    .filter((detalle) => detalle.importeBrutoCentavos > 0)
    .map((detalle, indice) => ({
      codigo: `__HORAS_EXTRA_${detalle.tipo}__`,
      tipo: "BONIFICACION" as const,
      tasa: 0,
      desde: vigenciaDesde,
      hasta: null,
      etapa: "BRUTO" as const,
      base: "BRUTO_SIN_FALTAS" as const,
      forma: "FIJO" as const,
      montoCentavos: detalle.importeBrutoCentavos,
      ordenAplicacion: 32760 + indice,
      conceptoId: 0,
      valorId: 0,
      nombre: calculo.modalidad === "MENSUAL"
        ? `Horas extra ${ADJETIVO_POR_TIPO[detalle.tipo]} (${textoHoras(detalle.horasExtra)} h al ${detalle.milesimas / 1000} % · valor hora ${textoPesos(calculo.resultado.valorHoraBaseCentavos)})`
        : `Recargo por horas extra ${ADJETIVO_POR_TIPO[detalle.tipo]} (${textoHoras(detalle.horasExtra)} h al ${detalle.milesimas / 1000} % · valor hora ${textoPesos(calculo.resultado.valorHoraBaseCentavos)})`,
      orden: 32760 + indice,
    }));
}
