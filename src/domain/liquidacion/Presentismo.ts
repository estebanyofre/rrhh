import { DomainError } from "@/domain/shared/DomainError";
import { calcularRemuneracionMensual } from "./CalculadorLiquidacion";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * M4.2 (UC-45 · RN-LIQ-38) y TK-67: el presentismo se configura por categoría
 * y vigencia, como monto fijo o porcentaje sobre el salario básico o sobre el
 * bruto. Ninguna propuesta se suma sola: RRHH decide en el borrador (UC-46).
 *
 * Las configuraciones guardadas antes de TK-67 conservan su criterio
 * (`ANTERIOR`): una injustificada elimina todo y las justificadas o
 * pendientes prorratean por días. Las vigencias nuevas guardan el criterio
 * `CONFIRMADO`: la injustificada computa según el efecto elegido (pérdida
 * total o prorrateo por días/horas), la justificada no reduce, la pendiente
 * no resta sola y genera revisión manual, y las tardanzas o salidas
 * anticipadas confirmadas solo cuentan en el prorrateo por horas.
 */
export type FormaPresentismo = "FIJO" | "PORCENTAJE";
export type BasePresentismo = "SALARIO_BASICO" | "BRUTO_SIN_FALTAS";
export type EfectoPresentismo = "PERDIDA_TOTAL" | "PRORRATEO";
export type ProrrateoPresentismo = "DIAS" | "HORAS";
export type CriterioPresentismo = "ANTERIOR" | "CONFIRMADO";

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
  /** Qué pasa ante una falta computable. En el criterio anterior no aplica. */
  readonly efecto: EfectoPresentismo;
  /** Unidad del prorrateo cuando el efecto es PRORRATEO. */
  readonly prorrateoPor: ProrrateoPresentismo;
  /** ANTERIOR conserva el comportamiento previo a TK-67; CONFIRMADO rige las vigencias nuevas. */
  readonly criterio: CriterioPresentismo;
}

export interface PropuestaPresentismo {
  readonly forma: FormaPresentismo;
  readonly base: BasePresentismo;
  readonly tasa: number | null;
  readonly montoCentavos: number | null;
  readonly vigenciaUsada: string;
  readonly efecto: EfectoPresentismo;
  readonly prorrateoPor: ProrrateoPresentismo;
  readonly criterio: CriterioPresentismo;
  readonly faltasInjustificadas: number;
  readonly faltasJustificadas: number;
  readonly faltasPendientes: number;
  readonly diasProgramados: number;
  readonly diasTrabajados: number;
  readonly minutosProgramados: number;
  readonly minutosTrabajados: number;
  /** Minutos de tardanzas y salidas anticipadas confirmadas del período. */
  readonly incidenciasMinutos: number;
  /**
   * TK-67: el prorrateo por horas no se puede calcular (sin minutos
   * programados o con minutos que se contradicen, posible doble conteo).
   * En ese caso no se inventa ningún descuento: el sugerido queda en el
   * premio completo y la propuesta exige revisión por falta de datos.
   */
  readonly datosInsuficientes: boolean;
  /** Premio completo del período, sin reducción. */
  readonly importeLlenoCentavos: number;
  /** Importe sugerido tras aplicar el efecto y el criterio. */
  readonly importeCentavos: number;
}

/** Valores por defecto de legado para quien configura sin los campos nuevos. */
export function normalizarConfiguracionPresentismo(
  config: ConfiguracionPresentismo,
): ConfiguracionPresentismo {
  return {
    ...config,
    efecto: config.efecto === "PRORRATEO" ? "PRORRATEO" : "PERDIDA_TOTAL",
    prorrateoPor: config.prorrateoPor === "HORAS" ? "HORAS" : "DIAS",
    criterio: config.criterio === "CONFIRMADO" ? "CONFIRMADO" : "ANTERIOR",
  };
}

export function validarConfiguracionPresentismo(config: ConfiguracionPresentismo): ConfiguracionPresentismo {
  if (config.forma !== "FIJO" && config.forma !== "PORCENTAJE") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (config.base !== "SALARIO_BASICO" && config.base !== "BRUTO_SIN_FALTAS") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  // Los campos de TK-67 son opcionales en los llamados anteriores: si vienen,
  // tienen que ser conocidos; si no vienen, rige el criterio anterior.
  if (config.efecto !== undefined && config.efecto !== "PERDIDA_TOTAL" && config.efecto !== "PRORRATEO") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (config.prorrateoPor !== undefined && config.prorrateoPor !== "DIAS" && config.prorrateoPor !== "HORAS") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (config.criterio !== undefined && config.criterio !== "ANTERIOR" && config.criterio !== "CONFIRMADO") {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (config.vigenteDesde === null || !esFechaCalendarioValida(config.vigenteDesde) ||
      !/^\d{4}-\d{2}-01$/.test(config.vigenteDesde)) {
    throw new DomainError("LIQ-PRESENTISMO-VIGENCIA-INVALIDA");
  }
  const normalizada = normalizarConfiguracionPresentismo(config);
  if (normalizada.forma === "FIJO") {
    if (config.montoCentavos === null || !Number.isSafeInteger(config.montoCentavos) || config.montoCentavos <= 0) {
      throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
    }
    return { ...normalizada, tasa: null };
  }
  if (config.tasa === null || !Number.isSafeInteger(config.tasa) || config.tasa < 0 || config.tasa > 100000) {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  return { ...normalizada, montoCentavos: null };
}

/**
 * UC-46 · RN-LIQ-40 y TK-67: el importe sugerido del presentismo. Con el
 * criterio anterior, una injustificada elimina todo y las demás prorratean
 * por días. Con el confirmado, la injustificada computa según el efecto
 * (pérdida total, o prorrateo por días o por horas restando también las
 * incidencias confirmadas), la justificada no reduce y la pendiente no
 * resta sola (genera revisión manual). Sin jornadas programadas o sin
 * configuración vigente, el importe es cero.
 */
export function calcularPresentismo(datos: {
  readonly configuracion: ConfiguracionPresentismo | null;
  readonly faltas: {
    readonly injustificadas: number;
    readonly justificadas: number;
    readonly pendientes: number;
  };
  readonly diasProgramados: number;
  readonly minutosProgramados?: number;
  readonly minutosInjustificados?: number;
  readonly incidenciasMinutos?: number;
  readonly salarioBasicoCentavos: number;
  readonly brutoSinFaltasCentavos: number;
}): PropuestaPresentismo {
  const { faltas, diasProgramados } = datos;
  const minutosProgramados = datos.minutosProgramados ?? 0;
  const minutosInjustificados = datos.minutosInjustificados ?? 0;
  const incidenciasMinutos = datos.incidenciasMinutos ?? 0;
  const vacia: PropuestaPresentismo = {
    forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: null, vigenciaUsada: "",
    efecto: "PERDIDA_TOTAL", prorrateoPor: "DIAS", criterio: "ANTERIOR",
    faltasInjustificadas: faltas.injustificadas, faltasJustificadas: faltas.justificadas,
    faltasPendientes: faltas.pendientes,
    diasProgramados, diasTrabajados: 0,
    minutosProgramados, minutosTrabajados: 0, incidenciasMinutos,
    datosInsuficientes: false,
    importeLlenoCentavos: 0, importeCentavos: 0,
  };
  if (!datos.configuracion) return vacia;
  const configuracion = normalizarConfiguracionPresentismo(datos.configuracion);
  if (!Number.isSafeInteger(diasProgramados) || diasProgramados < 0 ||
      !Number.isSafeInteger(minutosProgramados) || minutosProgramados < 0 ||
      !Number.isSafeInteger(minutosInjustificados) || minutosInjustificados < 0 ||
      minutosInjustificados > minutosProgramados ||
      !Number.isSafeInteger(incidenciasMinutos) || incidenciasMinutos < 0) {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  if (!Number.isSafeInteger(faltas.injustificadas) || faltas.injustificadas < 0 ||
      !Number.isSafeInteger(faltas.justificadas) || faltas.justificadas < 0 ||
      !Number.isSafeInteger(faltas.pendientes) || faltas.pendientes < 0 ||
      faltas.injustificadas + faltas.justificadas + faltas.pendientes > diasProgramados) {
    throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
  }
  const regla = {
    forma: configuracion.forma, base: configuracion.base,
    tasa: configuracion.forma === "PORCENTAJE" ? configuracion.tasa : null,
    montoCentavos: configuracion.forma === "FIJO" ? configuracion.montoCentavos : null,
    vigenciaUsada: configuracion.vigenteDesde,
    efecto: configuracion.efecto, prorrateoPor: configuracion.prorrateoPor,
    criterio: configuracion.criterio,
  };
  if (diasProgramados === 0) {
    return {
      ...vacia, ...regla,
      datosInsuficientes: configuracion.criterio === "CONFIRMADO" &&
        configuracion.efecto === "PRORRATEO" && configuracion.prorrateoPor === "HORAS" &&
        minutosProgramados === 0,
    };
  }

  const baseCentavos = configuracion.base === "SALARIO_BASICO"
    ? datos.salarioBasicoCentavos
    : datos.brutoSinFaltasCentavos;
  const importeLlenoCentavos = configuracion.forma === "FIJO"
    ? (configuracion.montoCentavos ?? 0)
    : calcularRemuneracionMensual(baseCentavos, configuracion.tasa ?? 0, 100000);

  let diasTrabajados: number;
  let minutosTrabajados: number;
  let importeCentavos: number;
  let datosInsuficientes = false;
  if (configuracion.criterio === "ANTERIOR") {
    diasTrabajados = faltas.injustificadas > 0
      ? 0
      : diasProgramados - faltas.justificadas - faltas.pendientes;
    minutosTrabajados = Math.max(0, minutosProgramados - minutosInjustificados);
    importeCentavos = faltas.injustificadas > 0
      ? 0
      : calcularRemuneracionMensual(importeLlenoCentavos, diasTrabajados, diasProgramados);
  } else if (configuracion.efecto === "PERDIDA_TOTAL") {
    diasTrabajados = diasProgramados - faltas.injustificadas;
    minutosTrabajados = Math.max(0, minutosProgramados - minutosInjustificados);
    importeCentavos = faltas.injustificadas > 0 ? 0 : importeLlenoCentavos;
  } else if (configuracion.prorrateoPor === "HORAS") {
    diasTrabajados = diasProgramados - faltas.injustificadas;
    if (minutosProgramados === 0 ||
        minutosInjustificados + incidenciasMinutos > minutosProgramados) {
      // Sin jornada en minutos, o con minutos que se contradicen (posible
      // doble conteo entre días injustificados e incidencias): no se cae
      // al prorrateo por días ni se inventa un descuento. El sugerido
      // queda en el premio completo y exige revisión por falta de datos.
      datosInsuficientes = true;
      minutosTrabajados = 0;
      importeCentavos = importeLlenoCentavos;
    } else {
      minutosTrabajados = minutosProgramados - minutosInjustificados - incidenciasMinutos;
      importeCentavos = calcularRemuneracionMensual(
        importeLlenoCentavos, minutosTrabajados, minutosProgramados,
      );
    }
  } else {
    // Prorrateo por días.
    diasTrabajados = diasProgramados - faltas.injustificadas;
    minutosTrabajados = Math.max(0, minutosProgramados - minutosInjustificados);
    importeCentavos = calcularRemuneracionMensual(
      importeLlenoCentavos, diasTrabajados, diasProgramados,
    );
  }
  return {
    ...regla,
    faltasInjustificadas: faltas.injustificadas,
    faltasJustificadas: faltas.justificadas,
    faltasPendientes: faltas.pendientes,
    diasProgramados, diasTrabajados,
    minutosProgramados, minutosTrabajados, incidenciasMinutos, datosInsuficientes,
    importeLlenoCentavos, importeCentavos,
  };
}

/**
 * TK-67: una propuesta pendiente requiere revisión manual cuando el importe
 * sugerido es menor que el premio completo, cuando hay faltas pendientes de
 * revisión o cuando un recálculo la devolvió a pendiente con aviso. La
 * revisión se resuelve aplicando la reducción o pagando el premio íntegro;
 * mientras tanto la propuesta sigue pendiente y bloquea el envío.
 */
export function requiereRevisionPresentismo(propuesta: {
  readonly estado: string;
  readonly importeCentavos: number;
  readonly importeLlenoCentavos?: number | null;
  readonly faltasPendientes?: number | null;
  readonly datosInsuficientes?: boolean | null;
  readonly avisado?: boolean | null;
}): boolean {
  if (propuesta.estado !== "PENDIENTE") return false;
  return propuesta.avisado === true ||
    propuesta.datosInsuficientes === true ||
    (propuesta.faltasPendientes ?? 0) > 0 ||
    propuesta.importeCentavos < (propuesta.importeLlenoCentavos ?? propuesta.importeCentavos);
}

/**
 * RN-LIQ-41: al recalcular, la decisión se conserva si la regla y el importe
 * no cambiaron; si cambian, la propuesta vuelve a pendiente con aviso. El
 * pago íntegro se conserva mientras el premio completo no cambie.
 */
export function decisionConservada(
  previa: {
    readonly estado: string; readonly importeCentavos: number; readonly vigenciaUsada: string;
    readonly forma: string; readonly base: string; readonly tasa: number | null;
    readonly montoCentavos: number | null;
    readonly efecto?: string | null; readonly prorrateoPor?: string | null;
    readonly criterio?: string | null;
    readonly importeLlenoCentavos?: number | null;
    readonly faltasPendientes?: number | null;
    readonly datosInsuficientes?: boolean | null;
    readonly importeAplicadoCentavos?: number | null;
  },
  nueva: PropuestaPresentismo,
): { estado: "PENDIENTE" | "APLICADO" | "DESCARTADO"; avisado: boolean; importeAplicadoCentavos: number | null } {
  if (previa.estado !== "APLICADO" && previa.estado !== "DESCARTADO") {
    return { estado: "PENDIENTE", avisado: false, importeAplicadoCentavos: null };
  }
  const igual = previa.importeCentavos === nueva.importeCentavos &&
    previa.vigenciaUsada === nueva.vigenciaUsada &&
    previa.forma === nueva.forma && previa.base === nueva.base &&
    (previa.tasa ?? null) === nueva.tasa && (previa.montoCentavos ?? null) === nueva.montoCentavos &&
    (previa.efecto ?? "PERDIDA_TOTAL") === nueva.efecto &&
    (previa.prorrateoPor ?? "DIAS") === nueva.prorrateoPor &&
    (previa.criterio ?? "ANTERIOR") === nueva.criterio &&
    (previa.importeLlenoCentavos ?? previa.importeCentavos) === nueva.importeLlenoCentavos &&
    (previa.datosInsuficientes ?? false) === nueva.datosInsuficientes &&
    (previa.faltasPendientes ?? 0) === nueva.faltasPendientes;
  if (!igual) return { estado: "PENDIENTE", avisado: true, importeAplicadoCentavos: null };
  if (previa.estado === "DESCARTADO") {
    return { estado: "DESCARTADO", avisado: false, importeAplicadoCentavos: null };
  }
  // El pago íntegro previo se conserva solo si el premio completo sigue
  // siendo el que se pagó; la aplicación de la reducción sigue el sugerido.
  const integroConservado = previa.importeAplicadoCentavos !== null &&
    previa.importeAplicadoCentavos !== undefined &&
    previa.importeAplicadoCentavos === nueva.importeLlenoCentavos;
  return {
    estado: "APLICADO", avisado: false,
    importeAplicadoCentavos: integroConservado ? nueva.importeLlenoCentavos : nueva.importeCentavos,
  };
}
