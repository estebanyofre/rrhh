import type { Tramo, VigenciaHorario } from "./Horario";

export type { Tramo, VigenciaHorario };

/**
 * Cálculo puro de las jornadas programadas en minutos enteros (M2.1,
 * RN-HOR-03 a RN-HOR-09). No consulta la base: recibe las vigencias de
 * horario del legajo y sus fechas activas.
 *
 * Resolución de cada fecha (RN-HOR-06), en orden de precedencia: la excepción
 * de esa fecha, después la regla mensual que aplique y por último la regla
 * semanal del día según la semana del ciclo anclada a la vigencia
 * (RN-HOR-04). Así las reglas combinadas nunca duplican tramos. La excepción
 * reemplaza el día, agregando, cambiando o quitando la jornada (RN-HOR-08).
 *
 * Un turno que cruza medianoche reparte sus minutos entre las dos fechas
 * calendario (RN-HOR-03): lo previo a las 24:00 queda en la fecha del tramo y
 * el resto suma a la fecha siguiente, aunque esa fecha no tenga jornada
 * propia. Los minutos solo se computan dentro de las fechas activas del
 * legajo (RN-HOR-07): los que caen en una fecha inactiva se descartan.
 */

export type FuenteJornada = "EXCEPCION" | "MENSUAL" | "SEMANAL";

export type JornadaFecha = {
  readonly fecha: string;
  /** De dónde salió la jornada; nulo cuando no hay jornada programada. */
  readonly fuente: FuenteJornada | null;
  /** Tramos que rigen el día, ya resueltos por precedencia. */
  readonly tramos: readonly Tramo[];
  /** Minutos programados atribuidos a la fecha, incluidos los cruzados que llegan del día anterior. */
  readonly minutos: number;
  /** Minutos que esta fecha aporta a la siguiente por cruzar medianoche. */
  readonly minutosAlDiaSiguiente: number;
};

export type DatosJornadas = {
  /** Todas las vigencias de horario del legajo, sin orden garantizado. */
  readonly horarios: readonly VigenciaHorario[];
  readonly fechaIngreso: string;
  readonly fechaEgreso?: string | null;
  /** Rango a calcular, inclusive en ambos extremos. */
  readonly desde: string;
  readonly hasta: string;
};

const MS_POR_DIA = 86_400_000;
const MINUTOS_DEL_DIA = 1440;

function diasDesdeEpoca(fecha: string): number {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return Math.floor(Date.UTC(anio, mes - 1, dia) / MS_POR_DIA);
}

function fechaDeDia(dia: number): string {
  return new Date(dia * MS_POR_DIA).toISOString().slice(0, 10);
}

/** 1 = lunes … 7 = domingo. */
function diaSemanaISO(dia: number): number {
  return ((new Date(dia * MS_POR_DIA).getUTCDay() + 6) % 7) + 1;
}

/** Qué ocurrencia del día de semana es esta fecha dentro de su mes (1 a 5). */
function ocurrenciaEnElMes(dia: number): number {
  const fecha = new Date(dia * MS_POR_DIA);
  const primeroDelMes = Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), 1) / MS_POR_DIA;
  const diaSemanaDelPrimero = diaSemanaISO(primeroDelMes);
  const diaDelMes = fecha.getUTCDate();
  const primeraOcurrencia = 1 + ((diaSemanaISO(dia) - diaSemanaDelPrimero + 7) % 7);
  return Math.floor((diaDelMes - primeraOcurrencia) / 7) + 1;
}

function minutosDelTramo(tramo: Tramo): { propios: number; cruzados: number } {
  // RN-HOR-03: hasta 1440 (24:00) no cruza; hasta <= desde cruza la medianoche.
  return tramo.hasta > tramo.desde
    ? { propios: tramo.hasta - tramo.desde, cruzados: 0 }
    : { propios: MINUTOS_DEL_DIA - tramo.desde, cruzados: tramo.hasta };
}

function ordenarTramos(tramos: readonly Tramo[]): Tramo[] {
  return [...tramos].sort((a, b) => a.desde - b.desde).map((tramo) => ({ ...tramo }));
}

type JornadaResuelta = {
  readonly fuente: FuenteJornada | null;
  readonly tramos: readonly Tramo[];
};

function resolverFecha(horarios: readonly VigenciaHorario[], dia: number, fecha: string): JornadaResuelta {
  // Vigencia vigente a la fecha: la que la cubre con inicio más reciente.
  const vigencias = horarios
    .filter((h) => h.vigenteDesde <= fecha && (h.vigenteHasta === null || h.vigenteHasta >= fecha))
    .sort((a, b) => a.vigenteDesde.localeCompare(b.vigenteDesde));
  const vigencia = vigencias.at(-1);
  if (!vigencia) return { fuente: null, tramos: [] };

  const excepcion = vigencia.excepciones.find((excepcion) => excepcion.fecha === fecha);
  if (excepcion) return { fuente: "EXCEPCION", tramos: ordenarTramos(excepcion.tramos) };

  const diaSemana = diaSemanaISO(dia);
  const mensual = vigencia.reglasMensuales.find((regla) => regla.diaSemana === diaSemana && regla.ocurrencia === ocurrenciaEnElMes(dia));
  if (mensual) return { fuente: "MENSUAL", tramos: ordenarTramos(mensual.tramos) };

  // RN-HOR-04: la semana del ciclo se cuenta en bloques de siete días desde la
  // fecha de inicio de la vigencia, de modo que el ciclo sobrevive al cruce de
  // meses y años.
  const ancla = diasDesdeEpoca(vigencia.vigenteDesde);
  const semanaCiclo = (Math.floor((dia - ancla) / 7) % vigencia.semanasCiclo + vigencia.semanasCiclo) % vigencia.semanasCiclo + 1;
  const semanal = vigencia.reglasSemanales.find((regla) => regla.diaSemana === diaSemana && regla.semanaCiclo === semanaCiclo);
  if (semanal) return { fuente: "SEMANAL", tramos: ordenarTramos(semanal.tramos) };

  return { fuente: null, tramos: [] };
}

/**
 * Calcula las jornadas programadas por fecha para el rango pedido. Los
 * legajos sin horario configurado devuelven todas las fechas sin jornada
 * (RN-HOR-09): la carga manual de horas sigue siendo la fuente de las horas.
 */
export function calcularJornadasProgramadas(datos: DatosJornadas): JornadaFecha[] {
  const desde = diasDesdeEpoca(datos.desde);
  const hasta = diasDesdeEpoca(datos.hasta);
  const ingreso = diasDesdeEpoca(datos.fechaIngreso);
  const egreso = datos.fechaEgreso ? diasDesdeEpoca(datos.fechaEgreso) : null;

  const jornadas: JornadaFecha[] = [];
  // Se evalúa también el día previo al rango para heredar los minutos
  // cruzados de medianoche que caen sobre la primera fecha pedida.
  let heredados = 0;
  for (let dia = desde - 1; dia <= hasta; dia++) {
    const fecha = fechaDeDia(dia);
    const activa = dia >= ingreso && (egreso === null || dia <= egreso);
    const resuelta = activa ? resolverFecha(datos.horarios, dia, fecha) : { fuente: null as FuenteJornada | null, tramos: [] as Tramo[] };

    let propios = 0;
    let cruzados = 0;
    for (const tramo of resuelta.tramos) {
      const reparto = minutosDelTramo(tramo);
      propios += reparto.propios;
      cruzados += reparto.cruzados;
    }

    if (dia >= desde) {
      jornadas.push({
        fecha,
        fuente: resuelta.fuente,
        tramos: resuelta.tramos,
        // RN-HOR-07: una fecha inactiva queda en cero aunque el turno del día
        // anterior le llegue minutos cruzados.
        minutos: activa ? propios + heredados : 0,
        minutosAlDiaSiguiente: cruzados,
      });
    }
    heredados = activa ? cruzados : 0;
  }
  return jornadas;
}

/** Suma los minutos programados de un conjunto de jornadas ya calculadas. */
export function totalMinutosProgramados(jornadas: readonly JornadaFecha[]): number {
  return jornadas.reduce((total, jornada) => total + jornada.minutos, 0);
}
