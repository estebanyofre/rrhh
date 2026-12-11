import { DomainError } from "@/domain/shared/DomainError";

/**
 * Configuración de horarios por empleado (M2.1, RN-HOR-01 a RN-HOR-08).
 *
 * Todas las horas se expresan en minutos desde las 00:00 del día que rige el
 * tramo: `desde` va de 0 a 1439 y `hasta` de 1 a 1440 (1440 es la medianoche
 * siguiente). Un tramo cuyo `hasta` es menor o igual que su `desde` cruza la
 * medianoche (por ejemplo 21:00 a 05:00 es `{ desde: 1260, hasta: 300 }`).
 * El intervalo entre dos tramos es una pausa y no cuenta como programado
 * (RN-HOR-02).
 */

export type Tramo = { readonly desde: number; readonly hasta: number };

/** Regla de un día de la semana dentro del ciclo. 1 = lunes … 7 = domingo. */
export type ReglaSemanal = {
  readonly diaSemana: number;
  /** Semana del ciclo a la que aplica (1 a `semanasCiclo` de la vigencia). */
  readonly semanaCiclo: number;
  readonly tramos: readonly Tramo[];
};

/** Regla del n-ésimo día de semana del mes (por ejemplo, el segundo sábado). */
export type ReglaMensual = {
  readonly diaSemana: number;
  /** 1 a 5. Si el mes no tiene esa ocurrencia, la regla no aplica ese mes. */
  readonly ocurrencia: number;
  readonly tramos: readonly Tramo[];
};

/**
 * Jornada puntual de una fecha: la reemplaza por tramos propios o la quita
 * (`sinJornada`, como un feriado). La fecha debe caer dentro de la vigencia.
 */
export type ExcepcionHorario = {
  readonly fecha: string;
  readonly sinJornada: boolean;
  readonly tramos: readonly Tramo[];
};

/** Una vigencia de horario del legajo. `vigenteHasta` nulo: vigente. */
export type VigenciaHorario = {
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
  /** Largo del ciclo semanal anclado a `vigenteDesde`. 1 = semanal fijo. */
  readonly semanasCiclo: number;
  readonly reglasSemanales: readonly ReglaSemanal[];
  readonly reglasMensuales: readonly ReglaMensual[];
  readonly excepciones: readonly ExcepcionHorario[];
};

const MESES_EN_EL_CICLO_MAXIMO = 26;
const regexFechaISO = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha calendario en texto ISO `YYYY-MM-DD`, válida como fecha real. */
export function esFechaISO(valor: string): boolean {
  if (!regexFechaISO.test(valor)) return false;
  const [anio = 0, mes = 1, dia = 1] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

/**
 * RN-HOR-08: valida una excepción sin conocer su vigencia (por ejemplo, al
 * agregarla a la vigencia abierta desde un caso de uso). Los límites de la
 * vigencia los verifica después la persistencia.
 */
export function validarExcepcionSuelta(excepcion: ExcepcionHorario): ExcepcionHorario {
  return validarExcepcionHorario(excepcion, excepcion.fecha, null);
}

function validarTramos(tramos: readonly Tramo[]): void {
  for (const { desde, hasta } of tramos) {
    const valido = Number.isInteger(desde) && Number.isInteger(hasta)
      && desde >= 0 && desde <= 1439 && hasta >= 1 && hasta <= 1440 && desde !== hasta;
    if (!valido) throw new DomainError("HOR-TRAMO-INVALIDO", { desde, hasta });
  }
}

function copiarTramos(tramos: readonly Tramo[]): Tramo[] {
  return tramos.map((tramo) => ({ ...tramo }));
}

/**
 * RN-HOR-08: valida una excepción puntual contra la vigencia que la contiene.
 * `vigenteHasta` nulo significa vigencia abierta.
 */
export function validarExcepcionHorario(
  excepcion: ExcepcionHorario,
  vigenteDesde: string,
  vigenteHasta: string | null,
): ExcepcionHorario {
  if (!esFechaISO(excepcion.fecha)) throw new DomainError("HOR-EXCEPCION-INVALIDA", { fecha: excepcion.fecha });
  if (excepcion.fecha < vigenteDesde || (vigenteHasta !== null && excepcion.fecha > vigenteHasta)) {
    throw new DomainError("HOR-EXCEPCION-INVALIDA", { fecha: excepcion.fecha });
  }
  if (excepcion.sinJornada && excepcion.tramos.length > 0) {
    throw new DomainError("HOR-EXCEPCION-INVALIDA", { fecha: excepcion.fecha });
  }
  if (!excepcion.sinJornada && excepcion.tramos.length === 0) {
    throw new DomainError("HOR-EXCEPCION-INVALIDA", { fecha: excepcion.fecha });
  }
  validarTramos(excepcion.tramos);
  return { ...excepcion, tramos: copiarTramos(excepcion.tramos) };
}

/**
 * Valida la definición completa de una vigencia de horario (RN-HOR-01 a
 * RN-HOR-08). Devuelve una copia normalizada o lanza `DomainError` con código
 * `HOR-*`.
 */
export function validarVigenciaHorario(vigencia: VigenciaHorario): VigenciaHorario {
  if (!esFechaISO(vigencia.vigenteDesde)) throw new DomainError("HOR-FECHA-INVALIDA", { vigenteDesde: vigencia.vigenteDesde });
  if (vigencia.vigenteHasta !== null) {
    if (!esFechaISO(vigencia.vigenteHasta)) throw new DomainError("HOR-FECHA-INVALIDA", { vigenteHasta: vigencia.vigenteHasta });
    if (vigencia.vigenteHasta < vigencia.vigenteDesde) throw new DomainError("HOR-VIGENCIA-INVALIDA");
  }
  if (!Number.isInteger(vigencia.semanasCiclo) || vigencia.semanasCiclo < 1 || vigencia.semanasCiclo > MESES_EN_EL_CICLO_MAXIMO) {
    throw new DomainError("HOR-CICLO-INVALIDO", { semanasCiclo: vigencia.semanasCiclo });
  }

  const semanalesVistas = new Set<string>();
  for (const regla of vigencia.reglasSemanales) {
    const clave = `${regla.diaSemana}:${regla.semanaCiclo}`;
    const valida = Number.isInteger(regla.diaSemana) && regla.diaSemana >= 1 && regla.diaSemana <= 7
      && Number.isInteger(regla.semanaCiclo) && regla.semanaCiclo >= 1 && regla.semanaCiclo <= vigencia.semanasCiclo;
    if (!valida) throw new DomainError("HOR-REGLA-INVALIDA", { clave });
    if (semanalesVistas.has(clave)) throw new DomainError("HOR-REGLA-DUPLICADA", { clave });
    semanalesVistas.add(clave);
    validarTramos(regla.tramos);
  }

  const mensualesVistas = new Set<string>();
  for (const regla of vigencia.reglasMensuales) {
    const clave = `${regla.diaSemana}:${regla.ocurrencia}`;
    const valida = Number.isInteger(regla.diaSemana) && regla.diaSemana >= 1 && regla.diaSemana <= 7
      && Number.isInteger(regla.ocurrencia) && regla.ocurrencia >= 1 && regla.ocurrencia <= 5;
    if (!valida) throw new DomainError("HOR-REGLA-INVALIDA", { clave });
    if (mensualesVistas.has(clave)) throw new DomainError("HOR-REGLA-DUPLICADA", { clave });
    mensualesVistas.add(clave);
    validarTramos(regla.tramos);
  }

  const fechasVistas = new Set<string>();
  for (const excepcion of vigencia.excepciones) {
    if (fechasVistas.has(excepcion.fecha)) throw new DomainError("HOR-EXCEPCION-DUPLICADA", { fecha: excepcion.fecha });
    fechasVistas.add(excepcion.fecha);
  }
  const excepciones = vigencia.excepciones.map((excepcion) =>
    validarExcepcionHorario(excepcion, vigencia.vigenteDesde, vigencia.vigenteHasta));

  return {
    ...vigencia,
    reglasSemanales: vigencia.reglasSemanales.map((regla) => ({ ...regla, tramos: copiarTramos(regla.tramos) })),
    reglasMensuales: vigencia.reglasMensuales.map((regla) => ({ ...regla, tramos: copiarTramos(regla.tramos) })),
    excepciones,
  };
}
