import { DomainError } from "@/domain/shared/DomainError";
import { tipoDeRecargo, type RecargoVigente, type TipoRecargo } from "./PropuestaHoras";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * TK-67 · Horas extra (dominio puro): clasifica los minutos de trabajo
 * efectivo por encima de un umbral —diario por fecha o mensual por período,
 * un solo criterio por categoría— y los valora con el recargo de su
 * fecha/franja (RN-LIQ-26).
 *
 * El llamador entrega solo trabajo efectivo: tramos trabajados (de la jornada
 * cumplida más las horas adicionales con tramo) y, para el criterio mensual,
 * minutos sin detalle de horario. Los minutos pagables no trabajados
 * (vacaciones, feriados sin jornada, faltas) quedan fuera de esta entrada.
 * El importe se redondea half-up una vez por tipo de recargo (RN-LIQ-18).
 */

export type CriterioHorasExtra = "DIARIO" | "MENSUAL";

export type BaseValorHoraExtra =
  | { readonly tipo: "POR_HORA"; readonly importePorHoraCentavos: number }
  | {
      readonly tipo: "MENSUAL_BASICO_DIVISOR";
      readonly basicoMensualCentavos: number;
      /** Divisor configurable por categoría, independiente del umbral. */
      readonly divisorHorasMensual: number;
    };

export interface ConfiguracionHorasExtra {
  readonly criterio: CriterioHorasExtra;
  /** DIARIO: minutos efectivos por fecha. MENSUAL: minutos efectivos del período. */
  readonly umbralMinutos: number;
  readonly base: BaseValorHoraExtra;
}

/** Tramo trabajado; `hasta <= desde` cruza la medianoche (RN-HOR-03), como en `Horario`. */
export interface TramoTrabajoEfectivo {
  readonly fecha: string;
  readonly desde: number;
  readonly hasta: number;
}

/** Minutos efectivos sin horario conocido (carga en minutos). Solo el criterio mensual los admite. */
export interface MinutosEfectivosSinDetalle {
  readonly fecha: string;
  readonly minutos: number;
}

export interface EntradaHorasExtra {
  readonly configuracion: ConfiguracionHorasExtra;
  readonly tramos: readonly TramoTrabajoEfectivo[];
  readonly minutosSinDetalle: readonly MinutosEfectivosSinDetalle[];
  /** Fechas ISO cargadas como feriado; ordenan la franja FERIADO (RN-LIQ-26). */
  readonly feriados: readonly string[];
  readonly recargos: readonly RecargoVigente[];
}

export interface MinutosExtraPorRecargo {
  readonly tipo: TipoRecargo;
  readonly minutosExtra: number;
  readonly horasExtra: number;
  readonly milesimas: number;
  readonly importeCentavos: number;
}

export interface ResultadoHorasExtra {
  readonly criterio: CriterioHorasExtra;
  readonly umbralMinutos: number;
  readonly minutosEfectivos: number;
  readonly minutosNormales: number;
  readonly minutosExtra: number;
  readonly horasExtra: number;
  /** Valor de la hora base redondeado a centavos; el importe no se redondea dos veces. */
  readonly valorHoraBaseCentavos: number;
  readonly detallePorRecargo: readonly MinutosExtraPorRecargo[];
  readonly detallePorFecha: readonly {
    readonly fecha: string;
    readonly minutosEfectivos: number;
    readonly minutosExtra: number;
  }[];
  readonly importeExtraCentavos: number;
}

const MS_POR_DIA = 86_400_000;
const MINUTOS_DEL_DIA = 1440;
const MINUTO_UMBRAL_SABADO = 780;
const ORDEN_TIPOS: readonly TipoRecargo[] = ["HABIL", "SABADO", "DOMINGO", "FERIADO"];

function fechaSiguiente(fecha: string): string {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia) + MS_POR_DIA).toISOString().slice(0, 10);
}

/** Clase de la fecha completa, para minutos sin horario (mismo criterio que la propuesta de horas). */
function claseDeFecha(fecha: string, feriados: readonly string[]): TipoRecargo {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  const diaSemana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
  if (diaSemana === 0) return "DOMINGO";
  if (feriados.includes(fecha)) return "FERIADO";
  if (diaSemana === 6) return "SABADO";
  return "HABIL";
}

export function validarConfiguracionHorasExtra(config: ConfiguracionHorasExtra): ConfiguracionHorasExtra {
  const invalida = () => new DomainError("LIQ-HORAS-EXTRA-CONFIG-INVALIDA");
  if (config.criterio !== "DIARIO" && config.criterio !== "MENSUAL") throw invalida();
  const maxUmbral = config.criterio === "DIARIO" ? MINUTOS_DEL_DIA : 31 * MINUTOS_DEL_DIA;
  if (!Number.isSafeInteger(config.umbralMinutos) || config.umbralMinutos < 0 || config.umbralMinutos > maxUmbral) {
    throw invalida();
  }
  if (config.base.tipo === "POR_HORA") {
    if (!Number.isSafeInteger(config.base.importePorHoraCentavos) || config.base.importePorHoraCentavos < 0) {
      throw invalida();
    }
  } else if (config.base.tipo === "MENSUAL_BASICO_DIVISOR") {
    if (!Number.isSafeInteger(config.base.basicoMensualCentavos) || config.base.basicoMensualCentavos < 0 ||
        !Number.isSafeInteger(config.base.divisorHorasMensual) || config.base.divisorHorasMensual <= 0) {
      throw invalida();
    }
  } else {
    throw invalida();
  }
  return config;
}

/** Redondeo half-up de un cociente de enteros, sin pasar por float. */
function redondearCocienteHalfUp(numerador: bigint, denominador: bigint): number {
  const resultado = (numerador * 2n + denominador) / (denominador * 2n);
  if (resultado > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("El importe excede el rango seguro.");
  return Number(resultado);
}

type Pieza = { readonly desde: number; readonly minutos: number; readonly tipo: TipoRecargo };

export function calcularHorasExtra(datos: EntradaHorasExtra): ResultadoHorasExtra {
  const config = validarConfiguracionHorasExtra(datos.configuracion);
  const recargoPorTipo = new Map<TipoRecargo, number>();
  for (const recargo of datos.recargos) {
    if (!ORDEN_TIPOS.includes(recargo.tipo) ||
        !Number.isSafeInteger(recargo.milesimas) || recargo.milesimas < 0 || recargo.milesimas > 100000 ||
        recargoPorTipo.has(recargo.tipo)) {
      throw new DomainError("LIQ-HORAS-EXTRA-RECARGO-INVALIDO", { tipo: recargo.tipo });
    }
    recargoPorTipo.set(recargo.tipo, recargo.milesimas);
  }

  // Piezas efectivas por fecha, en orden cronológico: primero los tramos con
  // reloj (partidos a las 13:00 del sábado) y después los minutos sin detalle.
  const piezasPorFecha = new Map<string, Pieza[]>();
  const agregar = (fecha: string, pieza: Pieza) => {
    const piezas = piezasPorFecha.get(fecha) ?? [];
    piezas.push(pieza);
    piezasPorFecha.set(fecha, piezas);
  };
  for (const tramo of datos.tramos) {
    if (!esFechaCalendarioValida(tramo.fecha) ||
        !Number.isInteger(tramo.desde) || tramo.desde < 0 || tramo.desde > 1439 ||
        !Number.isInteger(tramo.hasta) || tramo.hasta < 1 || tramo.hasta > 1440 ||
        tramo.desde === tramo.hasta) {
      throw new DomainError("LIQ-HORAS-EXTRA-TRAMO-INVALIDO", {
        fecha: tramo.fecha, desde: tramo.desde, hasta: tramo.hasta,
      });
    }
    const partes = tramo.hasta > tramo.desde
      ? [{ fecha: tramo.fecha, desde: tramo.desde, hasta: tramo.hasta }]
      : [
          { fecha: tramo.fecha, desde: tramo.desde, hasta: MINUTOS_DEL_DIA },
          { fecha: fechaSiguiente(tramo.fecha), desde: 0, hasta: tramo.hasta },
        ];
    for (const parte of partes) {
      const cortes = parte.hasta > MINUTO_UMBRAL_SABADO && parte.desde < MINUTO_UMBRAL_SABADO
        ? [MINUTO_UMBRAL_SABADO]
        : [];
      let desde = parte.desde;
      for (const corte of [...cortes, parte.hasta]) {
        agregar(parte.fecha, {
          desde,
          minutos: corte - desde,
          tipo: tipoDeRecargo(parte.fecha, desde, datos.feriados, false),
        });
        desde = corte;
      }
    }
  }
  for (const [fecha, piezas] of piezasPorFecha) {
    piezas.sort((a, b) => a.desde - b.desde);
    for (let i = 1; i < piezas.length; i++) {
      if (piezas[i - 1]!.desde + piezas[i - 1]!.minutos > piezas[i]!.desde) {
        throw new DomainError("LIQ-HORAS-EXTRA-SOLAPADA", { fecha });
      }
    }
  }
  const minutosSinDetallePorFecha = new Map<string, number>();
  for (const sinDetalle of datos.minutosSinDetalle) {
    if (!esFechaCalendarioValida(sinDetalle.fecha) ||
        !Number.isSafeInteger(sinDetalle.minutos) || sinDetalle.minutos < 1 || sinDetalle.minutos > MINUTOS_DEL_DIA) {
      throw new DomainError("LIQ-HORAS-EXTRA-MINUTOS-INVALIDOS", {
        fecha: sinDetalle.fecha, minutos: sinDetalle.minutos,
      });
    }
    if (config.criterio === "DIARIO") {
      throw new DomainError("LIQ-HORAS-EXTRA-SIN-DETALLE", { fecha: sinDetalle.fecha });
    }
    minutosSinDetallePorFecha.set(
      sinDetalle.fecha,
      (minutosSinDetallePorFecha.get(sinDetalle.fecha) ?? 0) + sinDetalle.minutos,
    );
  }
  for (const [fecha, minutos] of minutosSinDetallePorFecha) {
    const conDetalle = (piezasPorFecha.get(fecha) ?? []).reduce((total, pieza) => total + pieza.minutos, 0);
    if (conDetalle + minutos > MINUTOS_DEL_DIA) {
      throw new DomainError("LIQ-HORAS-EXTRA-MINUTOS-INVALIDOS", { fecha, minutos: conDetalle + minutos });
    }
  }
  const fechas = [...new Set([...piezasPorFecha.keys(), ...minutosSinDetallePorFecha.keys()])].sort();
  for (const fecha of fechas) {
    const minutos = minutosSinDetallePorFecha.get(fecha) ?? 0;
    if (minutos > 0) agregar(fecha, { desde: MINUTOS_DEL_DIA, minutos, tipo: claseDeFecha(fecha, datos.feriados) });
  }

  // Excedente cronológico: el umbral se consume con los primeros minutos
  // efectivos; en el criterio diario el contador se reinicia cada fecha.
  let minutosEfectivos = 0;
  const extraPorTipo = new Map<TipoRecargo, number>();
  const detallePorFecha: { fecha: string; minutosEfectivos: number; minutosExtra: number }[] = [];
  let consumido = 0;
  for (const fecha of fechas) {
    if (config.criterio === "DIARIO") consumido = 0;
    let efectivosFecha = 0;
    let extraFecha = 0;
    for (const pieza of piezasPorFecha.get(fecha) ?? []) {
      const hastaUmbral = Math.max(0, Math.min(pieza.minutos, config.umbralMinutos - consumido));
      const extra = pieza.minutos - hastaUmbral;
      consumido += pieza.minutos;
      efectivosFecha += pieza.minutos;
      extraFecha += extra;
      if (extra > 0) extraPorTipo.set(pieza.tipo, (extraPorTipo.get(pieza.tipo) ?? 0) + extra);
    }
    minutosEfectivos += efectivosFecha;
    detallePorFecha.push({ fecha, minutosEfectivos: efectivosFecha, minutosExtra: extraFecha });
  }

  const [baseNumerador, baseDenominador] = config.base.tipo === "POR_HORA"
    ? [BigInt(config.base.importePorHoraCentavos), 1n]
    : [BigInt(config.base.basicoMensualCentavos), BigInt(config.base.divisorHorasMensual)];
  const detallePorRecargo: MinutosExtraPorRecargo[] = ORDEN_TIPOS
    .filter((tipo) => (extraPorTipo.get(tipo) ?? 0) > 0)
    .map((tipo) => {
      const minutosExtra = extraPorTipo.get(tipo)!;
      const milesimas = recargoPorTipo.get(tipo);
      if (milesimas === undefined) {
        throw new DomainError("LIQ-HORAS-EXTRA-RECARGO-FALTANTE", { tipo });
      }
      const numerador = baseNumerador * BigInt(minutosExtra) * BigInt(100000 + milesimas);
      const denominador = baseDenominador * 60n * 100000n;
      return {
        tipo,
        minutosExtra,
        horasExtra: minutosExtra / 60,
        milesimas,
        importeCentavos: redondearCocienteHalfUp(numerador, denominador),
      };
    });
  const minutosExtra = [...extraPorTipo.values()].reduce((total, minutos) => total + minutos, 0);

  return {
    criterio: config.criterio,
    umbralMinutos: config.umbralMinutos,
    minutosEfectivos,
    minutosNormales: minutosEfectivos - minutosExtra,
    minutosExtra,
    horasExtra: minutosExtra / 60,
    valorHoraBaseCentavos: redondearCocienteHalfUp(baseNumerador, baseDenominador),
    detallePorRecargo,
    detallePorFecha,
    importeExtraCentavos: detallePorRecargo.reduce((total, detalle) => total + detalle.importeCentavos, 0),
  };
}
