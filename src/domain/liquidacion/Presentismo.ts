import { DomainError } from "@/domain/shared/DomainError";
import { calcularRemuneracionMensual } from "./CalculadorLiquidacion";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * M4.2 (UC-45 · RN-LIQ-38): el presentismo se configura por categoría y
 * vigencia, como monto fijo o porcentaje sobre el salario básico o sobre el
 * bruto. Ninguna propuesta se suma sola: RRHH decide en el borrador (UC-46).
 */
export type FormaPresentismo = "FIJO" | "PORCENTAJE";
export type BasePresentismo = "SALARIO_BASICO" | "BRUTO_SIN_FALTAS";

export interface ConfiguracionPresentismo {
  readonly categoriaId: number;
  readonly forma: FormaPresentismo;
  readonly base: BasePresentismo;
  /** Milésimas de punto porcentual: 5 % = 5000. Para forma PORCENTAJE. */
  readonly tasa: number | null;
  /** Centavos enteros. Para forma FIJO. */
  readonly montoCentavos: number | null;
  /** Primer día del mes, ISO YYYY-MM-DD. */
  readonly vigenteDesde: string;
}

export interface PropuestaPresentismo {
  readonly forma: FormaPresentismo;
  readonly base: BasePresentismo;
  readonly tasa: number | null;
  readonly montoCentavos: number | null;
  readonly vigenciaUsada: string;
  readonly faltasInjustificadas: number;
  readonly faltasJustificadas: number;
  readonly diasProgramados: number;
  readonly diasTrabajados: number;
  readonly importeCentavos: number;
}

export function validarConfiguracionPresentismo(config: ConfiguracionPresentismo): ConfiguracionPresentismo {
  if (config.forma !== "FIJO" && config.forma !== "PORCENTAJE") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (config.base !== "SALARIO_BASICO" && config.base !== "BRUTO_SIN_FALTAS") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (config.vigenteDesde === null || !esFechaCalendarioValida(config.vigenteDesde) ||
      !/^\d{4}-\d{2}-01$/.test(config.vigenteDesde)) {
    throw new DomainError("LIQ-PRESENTISMO-VIGENCIA-INVALIDA");
  }
  if (config.forma === "FIJO") {
    if (config.montoCentavos === null || !Number.isSafeInteger(config.montoCentavos) || config.montoCentavos <= 0) {
      throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
    }
    return { ...config, tasa: null };
  }
  if (config.tasa === null || !Number.isSafeInteger(config.tasa) || config.tasa < 0 || config.tasa > 100000) {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  return { ...config, montoCentavos: null };
}

/**
 * UC-46 · RN-LIQ-40: el importe propuesto del presentismo. Una falta
 * injustificada elimina todo el monto; las justificadas o pendientes
 * prorratean por días trabajados sobre días programados (half-up). Sin
 * jornadas programadas o sin configuración vigente, el importe es cero.
 */
export function calcularPresentismo(datos: {
  readonly configuracion: ConfiguracionPresentismo | null;
  readonly faltas: { readonly injustificadas: number; readonly otras: number };
  readonly diasProgramados: number;
  readonly salarioBasicoCentavos: number;
  readonly brutoSinFaltasCentavos: number;
}): PropuestaPresentismo {
  const { configuracion, faltas, diasProgramados } = datos;
  const vacia: PropuestaPresentismo = {
    forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: null, vigenciaUsada: "",
    faltasInjustificadas: faltas.injustificadas, faltasJustificadas: faltas.otras,
    diasProgramados, diasTrabajados: 0, importeCentavos: 0,
  };
  if (!configuracion) return vacia;
  if (!Number.isSafeInteger(diasProgramados) || diasProgramados < 0) {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (!Number.isSafeInteger(faltas.injustificadas) || faltas.injustificadas < 0 ||
      !Number.isSafeInteger(faltas.otras) || faltas.otras < 0 ||
      faltas.injustificadas + faltas.otras > diasProgramados) {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (diasProgramados === 0) {
    return {
      ...vacia, forma: configuracion.forma, base: configuracion.base,
      tasa: configuracion.forma === "PORCENTAJE" ? configuracion.tasa : null,
      montoCentavos: configuracion.forma === "FIJO" ? configuracion.montoCentavos : null,
      vigenciaUsada: configuracion.vigenteDesde,
    };
  }

  const baseCentavos = configuracion.base === "SALARIO_BASICO"
    ? datos.salarioBasicoCentavos
    : datos.brutoSinFaltasCentavos;
  const importeLleno = configuracion.forma === "FIJO"
    ? (configuracion.montoCentavos ?? 0)
    : calcularRemuneracionMensual(baseCentavos, configuracion.tasa ?? 0, 100000);
  const diasTrabajados = faltas.injustificadas > 0 ? 0 : diasProgramados - faltas.otras;
  const importeCentavos = faltas.injustificadas > 0
    ? 0
    : calcularRemuneracionMensual(importeLleno, diasTrabajados, diasProgramados);
  return {
    forma: configuracion.forma, base: configuracion.base,
    tasa: configuracion.forma === "PORCENTAJE" ? configuracion.tasa : null,
    montoCentavos: configuracion.forma === "FIJO" ? configuracion.montoCentavos : null,
    vigenciaUsada: configuracion.vigenteDesde,
    faltasInjustificadas: faltas.injustificadas, faltasJustificadas: faltas.otras,
    diasProgramados, diasTrabajados, importeCentavos,
  };
}

/**
 * RN-LIQ-41: al recalcular, la decisión se conserva si la regla y el importe
 * no cambiaron; si cambian, la propuesta vuelve a pendiente con aviso.
 */
export function decisionConservada(
  previa: { readonly estado: string; readonly importeCentavos: number; readonly vigenciaUsada: string;
    readonly forma: string; readonly base: string; readonly tasa: number | null; readonly montoCentavos: number | null },
  nueva: PropuestaPresentismo,
): { estado: "PENDIENTE" | "APLICADO" | "DESCARTADO"; avisado: boolean } {
  if (previa.estado !== "APLICADO" && previa.estado !== "DESCARTADO") {
    return { estado: "PENDIENTE", avisado: false };
  }
  const igual = previa.importeCentavos === nueva.importeCentavos &&
    previa.vigenciaUsada === nueva.vigenciaUsada &&
    previa.forma === nueva.forma && previa.base === nueva.base &&
    (previa.tasa ?? null) === nueva.tasa && (previa.montoCentavos ?? null) === nueva.montoCentavos;
  return igual
    ? { estado: previa.estado as "APLICADO" | "DESCARTADO", avisado: false }
    : { estado: "PENDIENTE", avisado: true };
}
