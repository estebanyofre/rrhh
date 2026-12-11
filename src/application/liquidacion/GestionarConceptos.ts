import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { validarTasaConcepto } from "@/domain/liquidacion/TasaConcepto";
import { esTasaRetroactiva } from "@/domain/liquidacion/TasaRetroactiva";
import type { IdDe } from "@/domain/shared/Ids";

export interface ValorConceptoVista {
  readonly id: number;
  /** Milésimas de punto porcentual: 11 % es 11000. */
  readonly tasa: number;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
  /** M4.1 (RN-LIQ-34): nulos en aportes y contribuciones. */
  readonly etapa: "BRUTO" | "NETO" | null;
  readonly base: "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO" | null;
  readonly forma: "FIJO" | "PORCENTAJE" | null;
  readonly montoCentavos: number | null;
  readonly ordenAplicacion: number | null;
}

export interface AsignacionConceptoVista {
  readonly id: number;
  readonly empleadoId: number | null;
  readonly categoriaId: number | null;
  readonly empleadoNombre: string | null;
  readonly categoriaNombre: string | null;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

export interface ConceptoVista {
  readonly id: number;
  readonly codigo: string;
  readonly nombre: string;
  readonly tipo: "APORTE" | "CONTRIBUCION" | "BONIFICACION" | "DESCUENTO";
  readonly alcance: "EMPLEADO" | "CATEGORIA";
  readonly orden: number;
  readonly activo: boolean;
  readonly valores: readonly ValorConceptoVista[];
  readonly asignaciones: readonly AsignacionConceptoVista[];
}

/** UC-28 · RN-LIQ-04 y RN-LIQ-05. */
export function crearCargarTasaConcepto(registro: {
  cargar(actor: ContextoUsuario, concepto: IdDe<"Concepto">, tasa: number, vigenteDesde: string): Promise<string | null | void>;
}) {
  return async (
    actor: ContextoUsuario, concepto: IdDe<"Concepto">, tasa: number, vigenteDesde: string,
  ) => {
    exigirPermiso(actor, "conceptos:administrar");
    const validada = validarTasaConcepto(tasa, vigenteDesde);
    const ultimoDiaPagado = await registro.cargar(actor, concepto, validada, vigenteDesde);
    return esTasaRetroactiva(vigenteDesde, ultimoDiaPagado ?? null);
  };
}
