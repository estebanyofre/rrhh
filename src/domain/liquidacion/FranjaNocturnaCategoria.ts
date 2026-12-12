import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * TK-68 · UC-77 · RN-LIQ-49 · Configuración de la franja nocturna por
 * categoría, con vigencia e historial. Sin tasas ni cálculo acá: quien
 * calcula consume esta configuración (TS: `configuracionFranjaNocturnaVigenteEn`;
 * SQL: `private.franja_nocturna_categoria_vigente(categoria, fecha)`).
 *
 * No se inventa ningún CCT: la franja por defecto es la legal, 21:00–06:00.
 * Una categoría puede extenderla en un sentido más favorable (empezar antes
 * de las 21:00 o terminar después de las 06:00), pero nunca reducirla: la
 * configuración debe contener la franja legal completa.
 *
 * Los extremos van en minutos desde las 00:00, como los tramos de horario:
 * `desdeMinutos` de 0 a 1439 y `hastaMinutos` de 1 a 1440 (1440 es la
 * medianoche siguiente). Un `hastaMinutos` menor o igual que el `desde`
 * cruza la medianoche (21:00–06:00 es `{ desdeMinutos: 1260, hastaMinutos: 360 }`).
 * Sin fila vigente en una fecha, rige `FRANJA_NOCTURNA_LEGAL`.
 */
export interface ConfiguracionFranjaNocturnaCategoria {
  readonly categoriaId: IdDe<"Categoria">;
  /** Entero de 0 a 1439: hora de inicio de la franja nocturna. */
  readonly desdeMinutos: number;
  /** Entero de 1 a 1440: hora de fin; si no supera al inicio, cruza la medianoche. */
  readonly hastaMinutos: number;
  /** ISO YYYY-MM-DD. */
  readonly vigenteDesde: string;
  readonly motivo: string | null;
}

/** Franja legal por defecto, 21:00–06:00. Es el piso: ninguna configuración la reduce. */
export const FRANJA_NOCTURNA_LEGAL = { desdeMinutos: 1260, hastaMinutos: 360 } as const;
export const FRANJA_NOCTURNA_LEGAL_DESDE_MINUTOS = FRANJA_NOCTURNA_LEGAL.desdeMinutos;
export const FRANJA_NOCTURNA_LEGAL_HASTA_MINUTOS = FRANJA_NOCTURNA_LEGAL.hastaMinutos;

/**
 * ¿La franja `[desdeMinutos, hastaMinutos)` contiene la franja legal
 * completa (21:00–24:00 y 00:00–06:00)? Es la regla de RN-LIQ-49: se puede
 * extender en sentido más favorable, nunca reducirla. Recibe extremos ya
 * dentro de sus rangos; fuera de ellos devuelve `false`.
 */
export function cubrirFranjaLegalNocturna(desdeMinutos: number, hastaMinutos: number): boolean {
  const valido = Number.isSafeInteger(desdeMinutos) && Number.isSafeInteger(hastaMinutos)
    && desdeMinutos >= 0 && desdeMinutos <= 1439
    && hastaMinutos >= 1 && hastaMinutos <= 1440
    && desdeMinutos !== hastaMinutos;
  if (!valido) return false;
  const cruzaMedianoche = hastaMinutos <= desdeMinutos;
  // Cubre 21:00–24:00 si empieza a más tardar a las 21:00 y llega a la medianoche.
  const cubreInicioLegal = desdeMinutos <= FRANJA_NOCTURNA_LEGAL_DESDE_MINUTOS
    && (cruzaMedianoche || hastaMinutos === 1440);
  // Cubre 00:00–06:00 si cruza la medianoche y termina a las 06:00 o después;
  // sin cruzar, solo desde las 00:00 (el día entero cubierto).
  const cubreFinLegal = cruzaMedianoche
    ? hastaMinutos >= FRANJA_NOCTURNA_LEGAL_HASTA_MINUTOS
    : desdeMinutos === 0 && hastaMinutos >= FRANJA_NOCTURNA_LEGAL_HASTA_MINUTOS;
  return cubreInicioLegal && cubreFinLegal;
}

export function validarConfiguracionFranjaNocturnaCategoria(
  datos: ConfiguracionFranjaNocturnaCategoria,
): ConfiguracionFranjaNocturnaCategoria {
  const extremosValidos = Number.isSafeInteger(datos.desdeMinutos) && Number.isSafeInteger(datos.hastaMinutos)
    && datos.desdeMinutos >= 0 && datos.desdeMinutos <= 1439
    && datos.hastaMinutos >= 1 && datos.hastaMinutos <= 1440
    && datos.desdeMinutos !== datos.hastaMinutos;
  if (!extremosValidos) {
    throw new DomainError("LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO", {
      desdeMinutos: datos.desdeMinutos,
      hastaMinutos: datos.hastaMinutos,
    });
  }
  if (!cubrirFranjaLegalNocturna(datos.desdeMinutos, datos.hastaMinutos)) {
    throw new DomainError("LIQ-FRANJA-NOCTURNA-REDUCIDA", {
      desdeMinutos: datos.desdeMinutos,
      hastaMinutos: datos.hastaMinutos,
    });
  }
  if (!datos.vigenteDesde || !esFechaCalendarioValida(datos.vigenteDesde)) {
    throw new DomainError("LIQ-FRANJA-NOCTURNA-VIGENCIA-INVALIDA", { vigenteDesde: datos.vigenteDesde });
  }
  const motivo = datos.motivo?.trim() ? datos.motivo.trim() : null;
  return { ...datos, motivo };
}

export interface VigenciaFranjaNocturnaCategoria {
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

/**
 * La configuración de una categoría vigente en `fecha` (ISO), o `undefined`
 * si ninguna vigencia la contiene —en ese caso rige la franja legal
 * (`FRANJA_NOCTURNA_LEGAL`). Recibe el historial ya cargado y no toca la base.
 */
export function configuracionFranjaNocturnaVigenteEn<T extends VigenciaFranjaNocturnaCategoria>(
  historial: readonly T[],
  fecha: string,
): T | undefined {
  return historial.find((configuracion) =>
    configuracion.vigenteDesde <= fecha &&
    (configuracion.vigenteHasta === null || configuracion.vigenteHasta >= fecha));
}
