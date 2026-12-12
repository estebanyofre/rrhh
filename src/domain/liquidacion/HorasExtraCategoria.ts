import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * TK-67 · Configuración de horas extra por categoría, con vigencia e
 * historial. Un criterio por categoría y vigencia —diario o mensual,
 * excluyentes— con su umbral en minutos. El divisor es propio de cada
 * categoría de modalidad mensual e independiente del umbral: el valor
 * hora de una categoría mensual se deriva como básico ÷ divisor. Una
 * categoría horaria no lleva divisor, porque su precio ya es por hora.
 * El cálculo de las horas extra y su liquidación no viven acá: quien
 * calcula consume esta configuración (TS: `configuracionHorasExtraVigenteEn`;
 * SQL: `private.hora_extra_categoria_vigente(categoria, fecha)`).
 */
export type AlcanceHorasExtraCategoria = "DIARIO" | "MENSUAL";
export type ModalidadCategoriaHorasExtra = "MENSUAL" | "HORARIA";

export interface ConfiguracionHorasExtraCategoria {
  readonly categoriaId: IdDe<"Categoria">;
  readonly modalidadCategoria: ModalidadCategoriaHorasExtra;
  readonly alcance: AlcanceHorasExtraCategoria;
  /** Entero en minutos: tope diario (0 a 1440) o mensual (0 a 44640) según el alcance. */
  readonly umbralMinutos: number;
  /** Horas mensuales divisorias del básico. Solo modalidad mensual; `null` en horaria. */
  readonly divisorHoras: number | null;
  /** ISO YYYY-MM-DD. */
  readonly vigenteDesde: string;
  readonly motivo: string | null;
}

const MAX_MINUTOS_DIARIO = 1440;
const MAX_MINUTOS_MENSUAL = 31 * 1440;

export function validarConfiguracionHorasExtraCategoria(
  datos: ConfiguracionHorasExtraCategoria,
): ConfiguracionHorasExtraCategoria {
  if (datos.modalidadCategoria !== "MENSUAL" && datos.modalidadCategoria !== "HORARIA") {
    throw new DomainError("LIQ-HORAS-EXTRA-VALOR-INVALIDO", { modalidadCategoria: datos.modalidadCategoria });
  }
  if (datos.alcance !== "DIARIO" && datos.alcance !== "MENSUAL") {
    throw new DomainError("LIQ-HORAS-EXTRA-ALCANCE-INVALIDO", { alcance: datos.alcance });
  }
  const maxMinutos = datos.alcance === "DIARIO" ? MAX_MINUTOS_DIARIO : MAX_MINUTOS_MENSUAL;
  if (!Number.isSafeInteger(datos.umbralMinutos) || datos.umbralMinutos < 0 || datos.umbralMinutos > maxMinutos) {
    throw new DomainError("LIQ-HORAS-EXTRA-VALOR-INVALIDO", { umbralMinutos: datos.umbralMinutos });
  }
  if (datos.modalidadCategoria === "MENSUAL") {
    if (datos.divisorHoras === null || !Number.isSafeInteger(datos.divisorHoras) || datos.divisorHoras <= 0) {
      throw new DomainError("LIQ-HORAS-EXTRA-VALOR-INVALIDO", { divisorHoras: datos.divisorHoras ?? "" });
    }
  } else if (datos.divisorHoras !== null) {
    throw new DomainError("LIQ-HORAS-EXTRA-VALOR-INVALIDO", { divisorHoras: datos.divisorHoras });
  }
  if (!datos.vigenteDesde || !esFechaCalendarioValida(datos.vigenteDesde)) {
    throw new DomainError("LIQ-HORAS-EXTRA-VIGENCIA-INVALIDA", { vigenteDesde: datos.vigenteDesde });
  }
  const motivo = datos.motivo?.trim() ? datos.motivo.trim() : null;
  return { ...datos, motivo };
}

export interface VigenciaHorasExtraCategoria {
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

/**
 * La configuración de una categoría vigente en `fecha` (ISO), o `undefined`
 * si ninguna vigencia la contiene. Es el contrato de lectura para el
 * cálculo: recibe el historial ya cargado y no toca la base.
 */
export function configuracionHorasExtraVigenteEn<T extends VigenciaHorasExtraCategoria>(
  historial: readonly T[],
  fecha: string,
): T | undefined {
  return historial.find((configuracion) =>
    configuracion.vigenteDesde <= fecha &&
    (configuracion.vigenteHasta === null || configuracion.vigenteHasta >= fecha));
}
