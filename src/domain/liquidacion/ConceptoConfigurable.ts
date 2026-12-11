import { DomainError } from "@/domain/shared/DomainError";
import { esFechaCalendarioValida } from "./SeleccionVigenciasLiquidacion";

/**
 * M4.1 (RN-LIQ-33/34): taxonomía y validación del concepto configurable.
 * La taxonomía se acota a la semántica vigente: APORTE/CONTRIBUCION conservan
 * su tratamiento RD-only y BONIFICACION/DESCUENTO expresan el sentido
 * suma/resta en la etapa bruto o neto (docs/02, sección M4.1).
 */
export type TipoConceptoM41 = "APORTE" | "CONTRIBUCION" | "BONIFICACION" | "DESCUENTO";
export type AlcanceConcepto = "EMPLEADO" | "CATEGORIA";
export type EtapaVigencia = "BRUTO" | "NETO";
export type BaseVigencia = "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO";
export type FormaVigencia = "FIJO" | "PORCENTAJE";

const TIPOS: readonly TipoConceptoM41[] = ["APORTE", "CONTRIBUCION", "BONIFICACION", "DESCUENTO"];
const ETAPAS: readonly EtapaVigencia[] = ["BRUTO", "NETO"];
const BASES: readonly BaseVigencia[] = ["BRUTO_SIN_FALTAS", "BRUTO_CON_FALTAS", "SALARIO_BASICO"];
const FORMAS: readonly FormaVigencia[] = ["FIJO", "PORCENTAJE"];

const esEtapa = (valor: unknown): valor is EtapaVigencia => ETAPAS.includes(valor as EtapaVigencia);
const esBase = (valor: unknown): valor is BaseVigencia => BASES.includes(valor as BaseVigencia);
const esForma = (valor: unknown): valor is FormaVigencia => FORMAS.includes(valor as FormaVigencia);
const esTextoLimpio = (valor: unknown): valor is string => typeof valor === "string" && valor.trim() !== "";

export interface VigenciaConceptoM41 {
  readonly etapa: EtapaVigencia | null;
  readonly base: BaseVigencia | null;
  readonly forma: FormaVigencia | null;
  /** Milésimas de punto porcentual: 10 % = 10000. Para forma PORCENTAJE. */
  readonly tasa: number | null;
  /** Centavos enteros. Para forma FIJO. */
  readonly montoCentavos: number | null;
  /** Primer día del mes, ISO YYYY-MM-DD. */
  readonly vigenteDesde: string;
}

export interface ConceptoM41Valido {
  readonly codigo: string;
  readonly nombre: string;
  readonly tipo: TipoConceptoM41;
  readonly alcance: AlcanceConcepto;
  readonly orden: number;
  readonly vigencia: VigenciaConceptoM41;
}

export function validarVigenciaM41(tipo: TipoConceptoM41, vigencia: VigenciaConceptoM41): VigenciaConceptoM41 {
  const etapaConfigurable = tipo === "BONIFICACION" || tipo === "DESCUENTO";
  let etapa = vigencia.etapa;
  let base = vigencia.base;
  const forma = vigencia.forma ?? (etapaConfigurable ? null : "PORCENTAJE");
  if (etapaConfigurable && !esEtapa(etapa)) throw new DomainError("LIQ-CONCEPTO-ETAPA-REQUERIDA");
  if (etapaConfigurable && !esBase(base)) throw new DomainError("LIQ-CONCEPTO-BASE-REQUERIDA");
  if (!esForma(forma)) throw new DomainError("LIQ-CONCEPTO-FORMA-REQUERIDA");
  if (!esFechaCalendarioValida(vigencia.vigenteDesde) ||
      !/^\d{4}-\d{2}-01$/.test(vigencia.vigenteDesde)) {
    throw new DomainError("LIQ-TASA-VIGENCIA-INVALIDA");
  }
  if (!etapaConfigurable) {
    // RN-LIQ-14: los aportes y contribuciones conservan su semántica.
    etapa = null;
    base = null;
  }
  const tasa = forma === "PORCENTAJE" ? vigencia.tasa : null;
  const montoCentavos = forma === "FIJO" ? vigencia.montoCentavos : null;
  if (forma === "PORCENTAJE" &&
      (tasa === null || !Number.isSafeInteger(tasa) || tasa < 0 || tasa > 100000)) {
    throw new DomainError("LIQ-TASA-VALOR-INVALIDO");
  }
  if (forma === "FIJO" &&
      (montoCentavos === null || !Number.isSafeInteger(montoCentavos) || montoCentavos <= 0)) {
    throw new DomainError("LIQ-CONCEPTO-MONTO-INVALIDO");
  }
  return { etapa, base, forma, tasa, montoCentavos, vigenteDesde: vigencia.vigenteDesde };
}

export function validarConceptoM41(datos: {
  readonly codigo: string;
  readonly nombre: string;
  readonly tipo: TipoConceptoM41;
  readonly alcance: AlcanceConcepto;
  readonly orden: number;
  readonly vigencia: VigenciaConceptoM41;
}): ConceptoM41Valido {
  if (!esTextoLimpio(datos.codigo)) throw new DomainError("LIQ-CONCEPTO-CODIGO-REQUERIDO");
  if (!esTextoLimpio(datos.nombre)) throw new DomainError("LIQ-CONCEPTO-NOMBRE-REQUERIDO");
  if (!TIPOS.includes(datos.tipo) || !["EMPLEADO", "CATEGORIA"].includes(datos.alcance)) {
    throw new DomainError("LIQ-CONCEPTO-ALCANCE-INVALIDO");
  }
  if (!Number.isSafeInteger(datos.orden) || datos.orden < 0) {
    throw new DomainError("LIQ-CONCEPTO-ORDEN-INVALIDO");
  }
  return {
    codigo: datos.codigo.trim(), nombre: datos.nombre.trim(), tipo: datos.tipo,
    alcance: datos.alcance, orden: datos.orden,
    vigencia: validarVigenciaM41(datos.tipo, datos.vigencia),
  };
}

export interface AsignacionConceptoValida {
  readonly empleadoId: number | null;
  readonly categoriaId: number | null;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

/** RN-LIQ-33: la asignación es por empleado o por categoría, nunca ambas. */
export function validarAsignacionConcepto(datos: {
  readonly empleadoId: number | null;
  readonly categoriaId: number | null;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}): AsignacionConceptoValida {
  const conEmpleado = Number.isSafeInteger(datos.empleadoId) && datos.empleadoId !== null && datos.empleadoId > 0;
  const conCategoria = Number.isSafeInteger(datos.categoriaId) && datos.categoriaId !== null && datos.categoriaId > 0;
  if (conEmpleado === conCategoria) throw new DomainError("LIQ-ASIGNACION-INVALIDA");
  if (!esFechaCalendarioValida(datos.vigenteDesde) ||
      (datos.vigenteHasta !== null && (!esFechaCalendarioValida(datos.vigenteHasta) ||
        datos.vigenteHasta < datos.vigenteDesde))) {
    throw new DomainError("LIQ-TASA-VIGENCIA-INVALIDA");
  }
  return {
    empleadoId: conEmpleado ? datos.empleadoId : null,
    categoriaId: conCategoria ? datos.categoriaId : null,
    vigenteDesde: datos.vigenteDesde, vigenteHasta: datos.vigenteHasta,
  };
}
