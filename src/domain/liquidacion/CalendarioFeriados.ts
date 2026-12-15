import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * TK-68 · RN-LIQ-47 (UC-75): calendario por empresa. Cada empresa carga sus
 * días especiales —feriado nacional o día no laborable— con fecha, nombre y
 * tipo; una misma fecha tiene como máximo un día en el calendario de la
 * empresa (lo garantiza la unicidad empresa+fecha en la base). La fecha no se
 * corrige: un día mal cargado se elimina y se vuelve a cargar.
 *
 * TK-68 · RN-LIQ-48 (UC-76): para un feriado nacional, Administración o RRHH
 * confirman los tramos efectivamente trabajados por un empleado, con motivo y
 * auditoría. El horario previsto es solo una sugerencia: esta confirmación no
 * lo lee ni lo acredita. Confirmar sin tramos significa «no trabajó» y es
 * distinto de no tener ninguna confirmación. Sin cálculo de liquidación acá:
 * quien liquida consume el calendario (`tipoCalendarioEn`,
 * `esFeriadoNacionalEn`) y los minutos efectivos confirmados.
 *
 * Contrato de tramos: cada tramo se ancla a la fecha del feriado, pero el que
 * cruza medianoche (`hasta <= desde`) no es entero del feriado: solo
 * `[desde, 1440)` cae en esa fecha y `[0, hasta)` es trabajo de la fecha
 * siguiente, que no toma el recargo de feriado salvo que también sea feriado
 * nacional. Quien liquida atribuye los minutos por `segmentosDeTramoEfectivo`;
 * `minutosEfectivosTotales` es el total trabajado anclado al feriado, no el
 * total atribuible a esa fecha.
 *
 * TK-103 · RN-LIQ-54: un día no laborable puede llevar la marca
 * `pagaSiNoTrabaja` (la modalidad horaria cobra lo programado si no trabaja);
 * un feriado nacional nunca. La confirmación de tramos (UC-76) rige también
 * para días no laborables desde TK-103.
 */
export type TipoCalendario = "FERIADO_NACIONAL" | "DIA_NO_LABORABLE";

/** Tramo efectivo en minutos desde la medianoche: `desde` 0 a 1439, `hasta` 1 a 1440; `hasta <= desde` cruza medianoche. */
export type TramoEfectivo = { readonly desde: number; readonly hasta: number };

export interface DiaCalendarioNuevo {
  /** ISO YYYY-MM-DD. */
  readonly fecha: string;
  readonly nombre: string;
  readonly tipo: TipoCalendario;
  /**
   * TK-103 · RN-LIQ-54: solo en un día no laborable; si no se trabaja, la
   * modalidad horaria cobra las horas programadas. Por defecto `false`; en
   * un feriado nacional siempre `false` (lo valida la base con un check).
   */
  readonly pagaSiNoTrabaja?: boolean;
}

export interface DiaCalendario extends DiaCalendarioNuevo {
  readonly id: number;
}

export interface CorreccionDiaCalendario {
  readonly nombre: string;
  readonly tipo: TipoCalendario;
  /** TK-103 · RN-LIQ-54: la marca paga-si-no-trabaja; solo vale en día no laborable. */
  readonly pagaSiNoTrabaja?: boolean;
}

export interface ConfirmacionFeriadoNueva {
  readonly empleadoId: EmpleadoId;
  readonly calendarioId: number;
  /** Tramos efectivamente trabajados; vacío significa «no trabajó» confirmado. */
  readonly tramos: readonly TramoEfectivo[];
  readonly motivo: string;
}

/** Estado derivado de una confirmación: sin fila, con tramos o confirmada sin trabajo. */
export type EstadoConfirmacionFeriado = "SIN_CONFIRMAR" | "CONFIRMADA_CON_TRABAJO" | "CONFIRMADA_SIN_TRABAJO";

const MINUTOS_DEL_DIA = 1440;

function nombreCalendarioValido(nombre: string): string {
  const limpio = nombre.trim();
  if (limpio === "") throw new DomainError("FER-CALENDARIO-NOMBRE-REQUERIDO");
  return limpio;
}

function tipoCalendarioValido(tipo: string): TipoCalendario {
  if (tipo !== "FERIADO_NACIONAL" && tipo !== "DIA_NO_LABORABLE") {
    throw new DomainError("FER-CALENDARIO-TIPO-INVALIDO", { tipo });
  }
  return tipo;
}

/** TK-103 · RN-LIQ-54: la marca solo puede valer en un día no laborable. */
function pagaSiNoTrabajaValido(tipo: TipoCalendario, pagaSiNoTrabaja: boolean | undefined): boolean {
  const marca = pagaSiNoTrabaja === true;
  if (marca && tipo !== "DIA_NO_LABORABLE") {
    throw new DomainError("FER-CALENDARIO-PAGA-INVALIDA", { tipo });
  }
  return marca;
}

/** RN-LIQ-47: valida un día nuevo del calendario y lo devuelve normalizado. */
export function validarDiaCalendario(datos: DiaCalendarioNuevo): DiaCalendarioNuevo {
  if (!datos.fecha || !esFechaCalendarioValida(datos.fecha)) {
    throw new DomainError("FER-CALENDARIO-FECHA-INVALIDA", { fecha: datos.fecha });
  }
  const tipo = tipoCalendarioValido(datos.tipo);
  return {
    fecha: datos.fecha,
    nombre: nombreCalendarioValido(datos.nombre),
    tipo,
    pagaSiNoTrabaja: pagaSiNoTrabajaValido(tipo, datos.pagaSiNoTrabaja),
  };
}

/** RN-LIQ-47: la corrección solo cambia nombre, tipo y la marca de pago; la fecha es inmutable. */
export function validarCorreccionDiaCalendario(datos: CorreccionDiaCalendario): CorreccionDiaCalendario {
  const tipo = tipoCalendarioValido(datos.tipo);
  return {
    nombre: nombreCalendarioValido(datos.nombre),
    tipo,
    pagaSiNoTrabaja: pagaSiNoTrabajaValido(tipo, datos.pagaSiNoTrabaja),
  };
}

/** RN-LIQ-47: el rango de consulta del calendario debe ser válido y no invertido. */
export function validarRangoCalendario(desde: string, hasta: string): { desde: string; hasta: string } {
  if (!esFechaCalendarioValida(desde) || !esFechaCalendarioValida(hasta) || hasta < desde) {
    throw new DomainError("FER-CALENDARIO-RANGO-INVALIDO", { desde, hasta });
  }
  return { desde, hasta };
}

/** Segmentos que ocupa un tramo dentro del día: un tramo que cruza medianoche ocupa el principio y el final. */
export function segmentosDeTramoEfectivo(tramo: TramoEfectivo): readonly { inicio: number; fin: number }[] {
  if (tramo.hasta > tramo.desde) return [{ inicio: tramo.desde, fin: tramo.hasta }];
  return [
    { inicio: tramo.desde, fin: MINUTOS_DEL_DIA },
    { inicio: 0, fin: tramo.hasta },
  ];
}

function validarTramoEfectivo(tramo: TramoEfectivo): void {
  const valido = Number.isInteger(tramo.desde) && Number.isInteger(tramo.hasta)
    && tramo.desde >= 0 && tramo.desde <= 1439 && tramo.hasta >= 1 && tramo.hasta <= MINUTOS_DEL_DIA
    && tramo.desde !== tramo.hasta;
  if (!valido) throw new DomainError("FER-CONFIRMACION-TRAMO-INVALIDO", { desde: tramo.desde, hasta: tramo.hasta });
}

/**
 * RN-LIQ-48: valida la confirmación completa —motivo obligatorio, cada tramo
 * dentro del día y sin solapes entre sí, también a través de la medianoche—
 * y la devuelve normalizada (motivo recortado, tramos ordenados por `desde`).
 * Una confirmación sin tramos es válida: confirma que el empleado no trabajó.
 */
export function validarConfirmacionFeriado(datos: ConfirmacionFeriadoNueva): ConfirmacionFeriadoNueva {
  const motivo = datos.motivo.trim();
  if (motivo === "") throw new DomainError("FER-CONFIRMACION-MOTIVO-REQUERIDO");
  for (const tramo of datos.tramos) validarTramoEfectivo(tramo);

  const segmentos = datos.tramos.flatMap((tramo) => segmentosDeTramoEfectivo(tramo));
  for (let i = 0; i < segmentos.length; i += 1) {
    for (let j = i + 1; j < segmentos.length; j += 1) {
      if (segmentos[i]!.inicio < segmentos[j]!.fin && segmentos[j]!.inicio < segmentos[i]!.fin) {
        throw new DomainError("FER-CONFIRMACION-TRAMO-SOLAPADO");
      }
    }
  }

  return {
    ...datos,
    motivo,
    tramos: [...datos.tramos]
      .sort((a, b) => a.desde - b.desde)
      .map((tramo) => ({ desde: tramo.desde, hasta: tramo.hasta })),
  };
}

/**
 * Minutos de un tramo efectivo anclado al feriado; si cruza medianoche, la
 * parte posterior a las 24:00 suma al total trabajado pero pertenece a la
 * fecha siguiente (ver el contrato de tramos del encabezado).
 */
export function minutosDeTramoEfectivo(tramo: TramoEfectivo): number {
  return tramo.hasta > tramo.desde
    ? tramo.hasta - tramo.desde
    : MINUTOS_DEL_DIA - tramo.desde + tramo.hasta;
}

/** Minutos efectivamente trabajados y confirmados en el feriado. */
export function minutosEfectivosTotales(tramos: readonly TramoEfectivo[]): number {
  return tramos.reduce((total, tramo) => total + minutosDeTramoEfectivo(tramo), 0);
}

/** Estado de la confirmación de un empleado en un feriado: `null` es «sin confirmar». */
export function estadoConfirmacionDe(tramos: readonly TramoEfectivo[] | null): EstadoConfirmacionFeriado {
  if (tramos === null) return "SIN_CONFIRMAR";
  return tramos.length > 0 ? "CONFIRMADA_CON_TRABAJO" : "CONFIRMADA_SIN_TRABAJO";
}

/**
 * Contrato de consumo (TK-68 · RN-LIQ-47): el tipo de calendario de una fecha
 * desde el calendario ya cargado, o `undefined` si la fecha no está cargada.
 */
export function tipoCalendarioEn(
  calendario: readonly DiaCalendarioNuevo[],
  fecha: string,
): TipoCalendario | undefined {
  return calendario.find((dia) => dia.fecha === fecha)?.tipo;
}

/** Contrato de consumo (TK-68 · RN-LIQ-47): si la fecha es un feriado nacional del calendario. */
export function esFeriadoNacionalEn(calendario: readonly DiaCalendarioNuevo[], fecha: string): boolean {
  return tipoCalendarioEn(calendario, fecha) === "FERIADO_NACIONAL";
}
