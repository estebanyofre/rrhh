import type { EmpresaId, UnidadNegocioId } from "@/domain/shared/Ids";

/**
 * Unidad de negocio: área de la empresa a la que pertenece cada empleado.
 * Los indicadores se agrupan por acá.
 */
export interface UnidadNegocio {
  readonly id: UnidadNegocioId;
  readonly empresaId: EmpresaId;
  readonly codigo: string;
  readonly nombre: string;
  readonly activa: boolean;
}
