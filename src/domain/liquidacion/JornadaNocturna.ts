import { DomainError } from "@/domain/shared/DomainError";
import type { Tramo } from "@/domain/personal/Horario";
import { FRANJA_NOCTURNA_LEGAL, cubrirFranjaLegalNocturna } from "./FranjaNocturnaCategoria";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * TK-68 · Jornada nocturna (dominio puro, RN-LIQ-50): clasifica las jornadas
 * trabajadas según la franja nocturna vigente de la categoría y el art. 200
 * de la LCT 20.744 —íntegramente nocturna entre las 21:00 y las 06:00 del día
 * siguiente, con tope de 7 h, y mixta cuando se alternan horas diurnas y
 * nocturnas—.
 *
 * Este módulo solo clasifica y mide minutos: no liquida importes ni decide
 * la política de pago. Cuando una jornada es mixta expone la equivalencia
 * del art. 200 (8 minutos por cada hora nocturna trabajada) como una única
 * métrica; si la reducción de jornada o el pago del exceso como tiempo
 * suplementario lo resuelven el convenio o la política que el llamador
 * aplique, nunca ambos caminos a la vez. La concurrencia con las horas
 * extra de TK-67 y con el feriado trabajado la coordina quien integra.
 *
 * La franja viene de la configuración de la categoría por vigencia
 * (RN-LIQ-49, `FranjaNocturnaCategoria`); la validación de este cálculo solo
 * garantiza que no reduzca la referencia legal 21:00–06:00. Sin
 * configuración, rige esa referencia. El tope de la íntegramente nocturna es
 * el general del art. 200 (7 h), con la salvedad de equipos rotativos. Los
 * tramos llegan con reloj, como en `Horario`: un tramo que
 * termina antes de lo que empieza cruza la medianoche y sus minutos se
 * reparten entre las dos fechas calendario.
 */

/** Tope general del art. 200 para la jornada íntegramente nocturna: 7 h. */
export const LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS = 420;

/**
 * Franja nocturna vigente de la categoría, en minutos del día
 * (`desdeMinutos` de 0 a 1439; `hastaMinutos` de 1 a 1440, con el mismo
 * criterio de cruce que un `Tramo`): es la franja de RN-LIQ-49 ya resuelta
 * para la fecha por quien integra, sin vigencia ni categoría. Una fila de
 * `ConfiguracionFranjaNocturnaCategoria` cumple esta forma.
 */
export interface ConfiguracionJornadaNocturna {
  readonly desdeMinutos: number;
  readonly hastaMinutos: number;
}

export type ConfiguracionJornadaNocturnaResuelta = ConfiguracionJornadaNocturna;

/**
 * Una jornada a clasificar: la fecha en que rigen sus tramos y los tramos
 * trabajados de esa jornada. Quien llama agrupa los tramos de la misma
 * jornada; una pausa entre tramos no cuenta como minutos trabajados.
 */
export interface JornadaParaNocturnidad {
  readonly fecha: string;
  readonly tramos: readonly Tramo[];
}

export interface EntradaJornadaNocturna {
  /** Franja vigente de la categoría; omitida, rige la referencia legal. */
  readonly configuracion?: ConfiguracionJornadaNocturna;
  readonly jornadas: readonly JornadaParaNocturnidad[];
  /**
   * Salvedad del art. 200: con horarios rotativos del régimen de trabajo por
   * equipos, el tope de 7 h de la jornada íntegramente nocturna no aplica.
   */
  readonly esEquipoRotativo?: boolean;
}

export type TipoJornadaNocturna = "DIURNA" | "MIXTA" | "INTEGRAMENTE_NOCTURNA";

export interface JornadaNocturnaClasificada {
  /** Fecha en que rigen los tramos de la jornada (su fecha de inicio). */
  readonly fecha: string;
  readonly tipo: TipoJornadaNocturna;
  readonly minutosTotales: number;
  readonly minutosNocturnos: number;
  readonly minutosDiurnos: number;
  /** Horas nocturnas decimales exactas (minutos ÷ 60, RN-LIQ-29). */
  readonly horasNocturnas: number;
  /**
   * Equivalencia mixta del art. 200: 8 minutos por cada hora nocturna, solo
   * si la jornada alterna horas diurnas y nocturnas. Es una métrica neutral:
   * el llamador decide si reduce la jornada o paga el exceso; este módulo
   * no aplica ninguna de las dos políticas ni valora importe alguno.
   */
  readonly minutosMixtaEquivalentes: number;
  readonly limiteIntegraMinutos: number;
  /** Falso solo con la salvedad de equipos rotativos del art. 200. */
  readonly limiteIntegraAplica: boolean;
  /** Minutos por encima del tope íntegro; cero cuando el tope no aplica. */
  readonly minutosSobreLimiteIntegra: number;
  readonly excedeLimiteIntegra: boolean;
}

export interface DetalleNocturnoPorFecha {
  readonly fecha: string;
  readonly minutosTotales: number;
  readonly minutosNocturnos: number;
  readonly minutosDiurnos: number;
}

export interface ResultadoJornadaNocturna {
  readonly franja: { readonly desdeMinutos: number; readonly hastaMinutos: number };
  readonly limiteIntegraMinutos: number;
  readonly esEquipoRotativo: boolean;
  readonly minutosTotales: number;
  readonly minutosNocturnos: number;
  readonly minutosDiurnos: number;
  readonly horasNocturnas: number;
  /** Suma de la equivalencia mixta de las jornadas mixtas; las íntegras no aportan. */
  readonly minutosMixtaEquivalentes: number;
  readonly cantidadJornadas: number;
  readonly cantidadDiurnas: number;
  readonly cantidadMixtas: number;
  readonly cantidadIntegramenteNocturnas: number;
  readonly cantidadQueExcedenLimiteIntegra: number;
  readonly jornadas: readonly JornadaNocturnaClasificada[];
  /** Minutos por fecha calendario, con el reparto de medianoche ya aplicado. */
  readonly detallePorFecha: readonly DetalleNocturnoPorFecha[];
}

const MS_POR_DIA = 86_400_000;
const MINUTOS_DEL_DIA = 1440;
const MINUTOS_EQUIVALENCIA_MIXTA_POR_HORA_NOCTURNA = 8;

function diaDe(fecha: string): number {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return Math.floor(Date.UTC(anio, mes - 1, dia) / MS_POR_DIA);
}

function fechaDeDia(dia: number): string {
  return new Date(dia * MS_POR_DIA).toISOString().slice(0, 10);
}

/** Fin de la ventana de un día de la franja, en minutos desde las 00:00 de su inicio. */
function finFranja(desdeMinutos: number, hastaMinutos: number): number {
  return hastaMinutos > desdeMinutos ? hastaMinutos : hastaMinutos + MINUTOS_DEL_DIA;
}

export function validarConfiguracionJornadaNocturna(
  configuracion: ConfiguracionJornadaNocturna,
): ConfiguracionJornadaNocturnaResuelta {
  const invalida = () => new DomainError("LIQ-JORNADA-NOCTURNA-CONFIG-INVALIDA", {
    desdeMinutos: configuracion.desdeMinutos,
    hastaMinutos: configuracion.hastaMinutos,
  });
  if (!Number.isSafeInteger(configuracion.desdeMinutos) || configuracion.desdeMinutos < 0 ||
      configuracion.desdeMinutos > 1439 ||
      !Number.isSafeInteger(configuracion.hastaMinutos) || configuracion.hastaMinutos < 1 ||
      configuracion.hastaMinutos > MINUTOS_DEL_DIA ||
      configuracion.desdeMinutos === configuracion.hastaMinutos ||
      !cubrirFranjaLegalNocturna(configuracion.desdeMinutos, configuracion.hastaMinutos)) {
    throw invalida();
  }
  return {
    desdeMinutos: configuracion.desdeMinutos,
    hastaMinutos: configuracion.hastaMinutos,
  };
}

/** Minutos de `[inicio, fin)` absolutos que caen dentro de alguna ventana diaria de la franja. */
function minutosNocturnosEn(
  inicio: number, fin: number,
  franja: { readonly desdeMinutos: number; readonly hastaMinutos: number },
): number {
  const finVentana = finFranja(franja.desdeMinutos, franja.hastaMinutos);
  const diaInicio = Math.floor(inicio / MINUTOS_DEL_DIA);
  let nocturnos = 0;
  for (let dia = diaInicio - 1; dia <= diaInicio + 2; dia++) {
    const desdeVentana = dia * MINUTOS_DEL_DIA + franja.desdeMinutos;
    const hastaVentana = dia * MINUTOS_DEL_DIA + finVentana;
    nocturnos += Math.max(0, Math.min(fin, hastaVentana) - Math.max(inicio, desdeVentana));
  }
  return nocturnos;
}

export function calcularJornadaNocturna(datos: EntradaJornadaNocturna): ResultadoJornadaNocturna {
  const configuracion = validarConfiguracionJornadaNocturna(
    datos.configuracion ?? FRANJA_NOCTURNA_LEGAL,
  );
  if (datos.esEquipoRotativo !== undefined && typeof datos.esEquipoRotativo !== "boolean") {
    throw new DomainError("LIQ-JORNADA-NOCTURNA-CONFIG-INVALIDA", {
      esEquipoRotativo: String(datos.esEquipoRotativo),
    });
  }
  const esEquipoRotativo = datos.esEquipoRotativo ?? false;
  const franja = {
    desdeMinutos: configuracion.desdeMinutos,
    hastaMinutos: configuracion.hastaMinutos,
  };

  type Pieza = { readonly inicio: number; readonly fin: number };
  const piezasPorJornada: { jornada: JornadaParaNocturnidad; piezas: Pieza[] }[] = [];
  const todasLasPiezas: Pieza[] = [];
  for (const jornada of datos.jornadas) {
    if (!esFechaCalendarioValida(jornada.fecha) || jornada.tramos.length === 0) {
      throw new DomainError("LIQ-JORNADA-NOCTURNA-TRAMO-INVALIDO", { fecha: jornada.fecha });
    }
    const dia = diaDe(jornada.fecha);
    const piezas: Pieza[] = [];
    for (const tramo of jornada.tramos) {
      if (!Number.isInteger(tramo.desde) || tramo.desde < 0 || tramo.desde > 1439 ||
          !Number.isInteger(tramo.hasta) || tramo.hasta < 1 || tramo.hasta > MINUTOS_DEL_DIA ||
          tramo.desde === tramo.hasta) {
        throw new DomainError("LIQ-JORNADA-NOCTURNA-TRAMO-INVALIDO", {
          fecha: jornada.fecha, desde: tramo.desde, hasta: tramo.hasta,
        });
      }
      const duracion = tramo.hasta > tramo.desde
        ? tramo.hasta - tramo.desde
        : tramo.hasta + MINUTOS_DEL_DIA - tramo.desde;
      const inicio = dia * MINUTOS_DEL_DIA + tramo.desde;
      const pieza = { inicio, fin: inicio + duracion };
      piezas.push(pieza);
      todasLasPiezas.push(pieza);
    }
    piezasPorJornada.push({ jornada, piezas });
  }

  // Ningún minuto puede contarse dos veces, también entre jornadas vecinas
  // que cruzan la medianoche.
  const ordenadas = [...todasLasPiezas].sort((a, b) => a.inicio - b.inicio || a.fin - b.fin);
  for (let i = 1; i < ordenadas.length; i++) {
    if (ordenadas[i - 1]!.fin > ordenadas[i]!.inicio) {
      throw new DomainError("LIQ-JORNADA-NOCTURNA-SOLAPADA", {
        fecha: fechaDeDia(Math.floor(ordenadas[i]!.inicio / MINUTOS_DEL_DIA)),
      });
    }
  }

  const limiteIntegraAplica = !esEquipoRotativo;
  const detalle = new Map<string, { totales: number; nocturnos: number }>();
  const jornadas: JornadaNocturnaClasificada[] = [];
  let minutosTotales = 0;
  let minutosNocturnos = 0;
  let minutosMixtaEquivalentes = 0;

  for (const { jornada, piezas } of piezasPorJornada) {
    let totales = 0;
    let nocturnos = 0;
    for (const pieza of piezas) {
      totales += pieza.fin - pieza.inicio;
      nocturnos += minutosNocturnosEn(pieza.inicio, pieza.fin, franja);
      // Reparto por fecha calendario, partido a la medianoche (RN-HOR-03).
      let cursor = pieza.inicio;
      while (cursor < pieza.fin) {
        const dia = Math.floor(cursor / MINUTOS_DEL_DIA);
        const finSegmento = Math.min(pieza.fin, (dia + 1) * MINUTOS_DEL_DIA);
        const fecha = fechaDeDia(dia);
        const acumulado = detalle.get(fecha) ?? { totales: 0, nocturnos: 0 };
        acumulado.totales += finSegmento - cursor;
        acumulado.nocturnos += minutosNocturnosEn(cursor, finSegmento, franja);
        detalle.set(fecha, acumulado);
        cursor = finSegmento;
      }
    }
    const diurnos = totales - nocturnos;
    const tipo: TipoJornadaNocturna = nocturnos === 0
      ? "DIURNA"
      : diurnos === 0 ? "INTEGRAMENTE_NOCTURNA" : "MIXTA";
    const equivalencia = tipo === "MIXTA"
      ? (nocturnos * MINUTOS_EQUIVALENCIA_MIXTA_POR_HORA_NOCTURNA) / 60
      : 0;
    const excede = tipo === "INTEGRAMENTE_NOCTURNA" && limiteIntegraAplica &&
      totales > LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS;
    jornadas.push({
      fecha: jornada.fecha,
      tipo,
      minutosTotales: totales,
      minutosNocturnos: nocturnos,
      minutosDiurnos: diurnos,
      horasNocturnas: nocturnos / 60,
      minutosMixtaEquivalentes: equivalencia,
      limiteIntegraMinutos: LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS,
      limiteIntegraAplica,
      minutosSobreLimiteIntegra: excede ? totales - LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS : 0,
      excedeLimiteIntegra: excede,
    });
    minutosTotales += totales;
    minutosNocturnos += nocturnos;
    minutosMixtaEquivalentes += equivalencia;
  }

  jornadas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  const detallePorFecha: DetalleNocturnoPorFecha[] = [...detalle.entries()]
    .sort(([fechaA], [fechaB]) => (fechaA < fechaB ? -1 : 1))
    .map(([fecha, acumulado]) => ({
      fecha,
      minutosTotales: acumulado.totales,
      minutosNocturnos: acumulado.nocturnos,
      minutosDiurnos: acumulado.totales - acumulado.nocturnos,
    }));

  return {
    franja,
    limiteIntegraMinutos: LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS,
    esEquipoRotativo,
    minutosTotales,
    minutosNocturnos,
    minutosDiurnos: minutosTotales - minutosNocturnos,
    horasNocturnas: minutosNocturnos / 60,
    minutosMixtaEquivalentes,
    cantidadJornadas: jornadas.length,
    cantidadDiurnas: jornadas.filter((jornada) => jornada.tipo === "DIURNA").length,
    cantidadMixtas: jornadas.filter((jornada) => jornada.tipo === "MIXTA").length,
    cantidadIntegramenteNocturnas:
      jornadas.filter((jornada) => jornada.tipo === "INTEGRAMENTE_NOCTURNA").length,
    cantidadQueExcedenLimiteIntegra: jornadas.filter((jornada) => jornada.excedeLimiteIntegra).length,
    jornadas,
    detallePorFecha,
  };
}
