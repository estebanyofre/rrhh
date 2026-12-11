import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import {
  validarAsignacionConcepto, validarConceptoM41, validarVigenciaM41, type TipoConceptoM41,
} from "@/domain/liquidacion/ConceptoConfigurable";
import type { EmpresaId, IdDe } from "@/domain/shared/Ids";

/**
 * UC-28 ampliado (M4.1 · RN-LIQ-33 a RN-LIQ-37): alta de conceptos con
 * etapa/base/forma/orden, nuevas vigencias y asignación por empleado o
 * categoría. El alta en el catálogo no aplica el concepto a nadie.
 */

export interface DatosNuevoConcepto {
  readonly empresaId: EmpresaId;
  readonly codigo: string;
  readonly nombre: string;
  readonly tipo: TipoConceptoM41;
  readonly alcance: "EMPLEADO" | "CATEGORIA";
  readonly orden: number;
  readonly vigencia: {
    readonly etapa: "BRUTO" | "NETO" | null;
    readonly base: "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO" | null;
    readonly forma: "FIJO" | "PORCENTAJE" | null;
    readonly tasa: number | null;
    readonly montoCentavos: number | null;
    readonly vigenteDesde: string;
  };
}

export interface DatosVigenciaConcepto {
  readonly etapa: "BRUTO" | "NETO" | null;
  readonly base: "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO" | null;
  readonly forma: "FIJO" | "PORCENTAJE" | null;
  readonly tasa: number | null;
  readonly montoCentavos: number | null;
  readonly vigenteDesde: string;
}

export interface DatosAsignacionConcepto {
  readonly conceptoId: IdDe<"Concepto">;
  readonly empleadoId: number | null;
  readonly categoriaId: number | null;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
}

export function crearCrearConcepto(registro: {
  crear(actor: ContextoUsuario, datos: DatosNuevoConcepto): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: DatosNuevoConcepto): Promise<void> => {
    exigirPermiso(actor, "conceptos:administrar");
    const validado = validarConceptoM41(datos);
    await registro.crear(actor, { ...datos, ...validado });
  };
}

export function crearCargarVigenciaConcepto(registro: {
  cargarVigencia(actor: ContextoUsuario, concepto: IdDe<"Concepto">, vigencia: DatosVigenciaConcepto): Promise<string | null>;
}) {
  return async (
    actor: ContextoUsuario, concepto: IdDe<"Concepto">, vigencia: DatosVigenciaConcepto,
  ): Promise<string | null> => {
    exigirPermiso(actor, "conceptos:administrar");
    const validada = validarVigenciaM41("BONIFICACION", { ...vigencia, tasa: vigencia.tasa });
    return registro.cargarVigencia(actor, concepto, validada);
  };
}

export function crearAsignarConcepto(registro: {
  asignar(actor: ContextoUsuario, datos: Omit<DatosAsignacionConcepto, "conceptoId"> & { conceptoId: IdDe<"Concepto"> }): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: DatosAsignacionConcepto): Promise<void> => {
    exigirPermiso(actor, "conceptos:administrar");
    const validada = validarAsignacionConcepto(datos);
    await registro.asignar(actor, { ...datos, ...validada });
  };
}
