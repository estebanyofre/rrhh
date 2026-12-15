import { DomainError } from "@/domain/shared/DomainError";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import type { TipoCalendario, TramoEfectivo } from "./CalendarioFeriados";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * TK-103 · Pago de días especiales (RN-LIQ-51 a RN-LIQ-55, UC-101): cada
 * empresa configura un porcentaje por caso y vigencia, en milésimas de punto
 * (100 % = 100000, rango 0..200000). El caso surge del tipo de día del
 * calendario (TK-68) y de si hubo trabajo confirmado (UC-76 extendido a días
 * no laborables):
 *
 * - Feriado trabajado: solo el adicional sobre las horas confirmadas
 *   atribuidas a la fecha (RN-LIQ-52).
 * - Feriado no trabajado: en modalidad horaria, las horas programadas sin la
 *   excepción de feriado (RN-LIQ-53).
 * - Día no laborable trabajado: solo el adicional de su porcentaje, que nace
 *   en 0 % y entonces no genera detalle (RN-LIQ-54).
 * - Día no laborable no trabajado con la marca `pagaSiNoTrabaja`: en horaria,
 *   las horas programadas (sin excepción) a su porcentaje (RN-LIQ-54).
 *
 * El valor hora sigue RN-LIQ-45: precio por hora en horaria; básico ÷
 * divisor propio de la categoría en mensual. Sin divisor no se calcula el
 * adicional trabajado: se devuelve la advertencia, nunca un divisor supuesto.
 * El importe se redondea half-up una vez por rubro (caso y porcentaje
 * aplicado), sin redondear dos veces el valor hora mensual (RN-LIQ-18/55).
 */
export type CasoPagoDiaEspecial =
  | "FERIADO_TRABAJADO"
  | "FERIADO_NO_TRABAJADO"
  | "NO_LABORABLE_TRABAJADO"
  | "NO_LABORABLE_NO_TRABAJADO";

export const CASOS_PAGO_DIAS_ESPECIALES: readonly CasoPagoDiaEspecial[] = [
  "FERIADO_TRABAJADO",
  "FERIADO_NO_TRABAJADO",
  "NO_LABORABLE_TRABAJADO",
  "NO_LABORABLE_NO_TRABAJADO",
];

export interface PorcentajeDiaEspecialNuevo {
  readonly empresaId: number;
  readonly caso: CasoPagoDiaEspecial;
  readonly milesimas: number;
  /** ISO YYYY-MM-DD. */
  readonly vigenteDesde: string;
  readonly motivo?: string;
}

/** Una fila de la configuración ya guardada, tal como la consume el cálculo. */
export interface PorcentajeDiaEspecialVigente {
  readonly caso: CasoPagoDiaEspecial;
  readonly milesimas: number;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

const MAX_MILESIMAS = 200000;

/** RN-LIQ-51: valida un porcentaje nuevo (UC-101) y lo devuelve normalizado. */
export function validarPorcentajeDiaEspecial(datos: PorcentajeDiaEspecialNuevo): PorcentajeDiaEspecialNuevo {
  if (!CASOS_PAGO_DIAS_ESPECIALES.includes(datos.caso)) {
    throw new DomainError("FER-PAGO-CASO-INVALIDO", { caso: datos.caso });
  }
  if (!Number.isSafeInteger(datos.milesimas) || datos.milesimas < 0 || datos.milesimas > MAX_MILESIMAS) {
    throw new DomainError("FER-PAGO-PORCENTAJE-INVALIDO", { milesimas: datos.milesimas });
  }
  if (!datos.vigenteDesde || !esFechaCalendarioValida(datos.vigenteDesde)) {
    throw new DomainError("FER-PAGO-VIGENCIA-INVALIDA", { vigenteDesde: datos.vigenteDesde });
  }
  return { ...datos, motivo: datos.motivo?.trim() || undefined };
}

/** RN-LIQ-51: el porcentaje del caso vigente en `fecha`, o `null` si ninguno la contiene. */
export function porcentajeDiaEspecialVigenteEn(
  porcentajes: readonly PorcentajeDiaEspecialVigente[],
  caso: CasoPagoDiaEspecial,
  fecha: string,
): number | null {
  const vigentes = porcentajes.filter((p) =>
    p.caso === caso && p.vigenteDesde <= fecha && (p.vigenteHasta === null || p.vigenteHasta >= fecha));
  if (vigentes.length > 1) throw new DomainError("FER-PAGO-VIGENCIA-SOLAPADA", { caso, fecha });
  return vigentes[0]?.milesimas ?? null;
}

function filaVigenteEn(
  porcentajes: readonly PorcentajeDiaEspecialVigente[],
  caso: CasoPagoDiaEspecial,
  fecha: string,
): PorcentajeDiaEspecialVigente | undefined {
  return porcentajes.find((p) =>
    p.caso === caso && p.vigenteDesde <= fecha && (p.vigenteHasta === null || p.vigenteHasta >= fecha));
}

/**
 * Un día especial del período para un empleado. `confirmacion` es `null` sin
 * confirmación guardada, `[]` confirmada sin trabajo, o los tramos
 * efectivamente trabajados (UC-76). Los minutos atribuidos a la fecha son la
 * parte del tramo hasta medianoche (el resto pertenece a la fecha siguiente,
 * salvo que tenga su propia confirmación, como en TK-68/RN-LIQ-48).
 */
export interface DiaEspecialParaPago {
  readonly fecha: string;
  readonly tipo: TipoCalendario;
  readonly pagaSiNoTrabaja?: boolean;
  readonly confirmacion: readonly TramoEfectivo[] | null;
}

export interface EntradaPagoDiasEspeciales {
  readonly modalidad: "MENSUAL" | "HORARIA";
  readonly precioCentavos: number | null;
  /** Divisor propio de la categoría mensual (RN-LIQ-42/45); nulo en horaria o sin configurar. */
  readonly divisorHoras: number | null;
  readonly fechaIngreso: string;
  readonly fechaEgreso?: string | null;
  /** Período de liquidación, inclusive en ambos extremos (ISO). */
  readonly desde: string;
  readonly hasta: string;
  readonly horarios: readonly VigenciaHorario[];
  readonly dias: readonly DiaEspecialParaPago[];
  readonly porcentajes: readonly PorcentajeDiaEspecialVigente[];
}

export interface DetallePagoDiaEspecial {
  readonly caso: CasoPagoDiaEspecial;
  readonly minutos: number;
  /** Horas decimales exactas (minutos ÷ 60, RN-LIQ-29). */
  readonly horas: number;
  /** Valor de la hora base redondeado a centavos; el importe no se redondea dos veces. */
  readonly valorHoraBaseCentavos: number;
  readonly milesimas: number;
  readonly importeCentavos: number;
  /** Vigencia del porcentaje aplicado, para congelarla en la línea (RN-LIQ-21). */
  readonly vigenteDesde: string;
  readonly fechas: readonly string[];
}

export type CodigoAdvertenciaPagoDiaEspecial =
  | "FER-PAGO-SIN-DIVISOR"
  | "FER-PAGO-SIN-PORCENTAJE"
  | "FER-PAGO-SIN-PRECIO";

export interface AdvertenciaPagoDiaEspecial {
  readonly codigo: CodigoAdvertenciaPagoDiaEspecial;
  readonly fecha: string;
  readonly caso: CasoPagoDiaEspecial;
}

export interface ResultadoPagoDiasEspeciales {
  readonly detallePorCaso: readonly DetallePagoDiaEspecial[];
  readonly importeTotalCentavos: number;
  readonly advertencias: readonly AdvertenciaPagoDiaEspecial[];
}

const MINUTOS_DEL_DIA = 1440;

/** Minutos de un tramo confirmado atribuibles a su fecha ancla (hasta medianoche). */
function minutosAtribuidosAFecha(tramo: TramoEfectivo): number {
  return tramo.hasta > tramo.desde ? tramo.hasta - tramo.desde : MINUTOS_DEL_DIA - tramo.desde;
}

/**
 * Minutos confirmados atribuibles a la fecha ancla de una confirmación: cada
 * tramo aporta solo hasta medianoche (la parte posterior pertenece a la
 * fecha siguiente). Lo comparten el pago de días especiales (RN-LIQ-52) y la
 * propuesta de horas (RN-LIQ-27, TK-103 ronda 2).
 */
export function minutosConfirmadosAtribuidos(tramos: readonly TramoEfectivo[]): number {
  return tramos.reduce((total, tramo) => total + minutosAtribuidosAFecha(tramo), 0);
}

/** Redondeo half-up de un cociente de enteros, sin pasar por float. */
function redondearCocienteHalfUp(numerador: bigint, denominador: bigint): number {
  const resultado = (numerador * 2n + denominador) / (denominador * 2n);
  if (resultado > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("El importe excede el rango seguro.");
  return Number(resultado);
}

/**
 * RN-LIQ-53/54: minutos programados de cada fecha sin las excepciones de los
 * días especiales —lo que el empleado hubiera trabajado— dentro de sus
 * fechas activas. Una excepción de otro motivo se conserva.
 */
export function minutosProgramadosSinExcepcion(
  entrada: Pick<EntradaPagoDiasEspeciales,
    "horarios" | "fechaIngreso" | "fechaEgreso" | "desde" | "hasta" | "dias">,
): ReadonlyMap<string, number> {
  const fechasEspeciales = new Set(entrada.dias.map((dia) => dia.fecha));
  const horariosSinExcepcion = entrada.horarios.map((horario) => ({
    ...horario,
    excepciones: horario.excepciones.filter((excepcion) => !fechasEspeciales.has(excepcion.fecha)),
  }));
  const jornadas = calcularJornadasProgramadas({
    horarios: horariosSinExcepcion,
    fechaIngreso: entrada.fechaIngreso,
    fechaEgreso: entrada.fechaEgreso ?? null,
    desde: entrada.desde,
    hasta: entrada.hasta,
  });
  return new Map(jornadas.map((jornada) => [jornada.fecha, jornada.minutos]));
}

/**
 * RN-LIQ-52 a RN-LIQ-55: calcula el pago de días especiales de un empleado en
 * el período. Función pura: no toca la base y no lee la jornada prevista
 * como trabajo (el trabajo lo acredita solo la confirmación). Los rubros con
 * importe cero (p. ej. el día no laborable trabajado al 0 % inicial) no
 * generan detalle.
 */
export function calcularPagoDiasEspeciales(entrada: EntradaPagoDiasEspeciales): ResultadoPagoDiasEspeciales {
  const advertencias: AdvertenciaPagoDiaEspecial[] = [];
  const grupos = new Map<string, {
    caso: CasoPagoDiaEspecial;
    milesimas: number;
    vigenteDesde: string;
    minutos: number;
    fechas: string[];
  }>();
  const programados = entrada.horarios.length > 0
    ? minutosProgramadosSinExcepcion(entrada)
    : new Map<string, number>();

  for (const dia of entrada.dias) {
    if (dia.fecha < entrada.desde || dia.fecha > entrada.hasta) continue;
    const minutosConfirmados = dia.confirmacion === null
      ? 0
      : minutosConfirmadosAtribuidos(dia.confirmacion);
    const caso: CasoPagoDiaEspecial | null = minutosConfirmados > 0
      ? (dia.tipo === "FERIADO_NACIONAL" ? "FERIADO_TRABAJADO" : "NO_LABORABLE_TRABAJADO")
      : dia.tipo === "FERIADO_NACIONAL"
        ? "FERIADO_NO_TRABAJADO"
        : dia.pagaSiNoTrabaja === true ? "NO_LABORABLE_NO_TRABAJADO" : null;
    if (caso === null) continue;

    const esTrabajado = caso === "FERIADO_TRABAJADO" || caso === "NO_LABORABLE_TRABAJADO";
    const minutos = esTrabajado ? minutosConfirmados : (programados.get(dia.fecha) ?? 0);
    if (minutos <= 0) continue;
    // El mensual ya tiene el feriado/día no laborable no trabajado en el sueldo.
    if (!esTrabajado && entrada.modalidad === "MENSUAL") continue;

    if (entrada.precioCentavos === null || !Number.isSafeInteger(entrada.precioCentavos) || entrada.precioCentavos < 0) {
      advertencias.push({ codigo: "FER-PAGO-SIN-PRECIO", fecha: dia.fecha, caso });
      continue;
    }
    if (entrada.modalidad === "MENSUAL"
      && (entrada.divisorHoras === null || !Number.isSafeInteger(entrada.divisorHoras) || entrada.divisorHoras <= 0)) {
      // Solo el trabajo confirmado necesita derivar el valor hora del básico.
      advertencias.push({ codigo: "FER-PAGO-SIN-DIVISOR", fecha: dia.fecha, caso });
      continue;
    }
    const fila = filaVigenteEn(entrada.porcentajes, caso, dia.fecha);
    if (!fila) {
      advertencias.push({ codigo: "FER-PAGO-SIN-PORCENTAJE", fecha: dia.fecha, caso });
      continue;
    }
    const clave = `${caso}|${fila.milesimas}|${fila.vigenteDesde}`;
    const grupo = grupos.get(clave) ?? {
      caso, milesimas: fila.milesimas, vigenteDesde: fila.vigenteDesde, minutos: 0, fechas: [],
    };
    grupo.minutos += minutos;
    grupo.fechas.push(dia.fecha);
    grupos.set(clave, grupo);
  }

  const precio = entrada.precioCentavos ?? 0;
  const denominadorValorHora = entrada.modalidad === "MENSUAL" ? BigInt(entrada.divisorHoras ?? 1) : 1n;
  const detallePorCaso: DetallePagoDiaEspecial[] = [...grupos.values()]
    .sort((a, b) =>
      CASOS_PAGO_DIAS_ESPECIALES.indexOf(a.caso) - CASOS_PAGO_DIAS_ESPECIALES.indexOf(b.caso)
      || a.milesimas - b.milesimas)
    .flatMap((grupo) => {
      const importeCentavos = redondearCocienteHalfUp(
        BigInt(precio) * BigInt(grupo.minutos) * BigInt(grupo.milesimas),
        denominadorValorHora * 60n * 100000n,
      );
      if (importeCentavos <= 0) return [];
      return [{
        caso: grupo.caso,
        minutos: grupo.minutos,
        horas: grupo.minutos / 60,
        valorHoraBaseCentavos: redondearCocienteHalfUp(BigInt(precio), denominadorValorHora),
        milesimas: grupo.milesimas,
        importeCentavos,
        vigenteDesde: grupo.vigenteDesde,
        fechas: [...grupo.fechas].sort(),
      }];
    });

  return {
    detallePorCaso,
    importeTotalCentavos: detallePorCaso.reduce((total, detalle) => total + detalle.importeCentavos, 0),
    advertencias,
  };
}
