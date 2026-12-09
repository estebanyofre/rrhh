import type { UnidadNegocio } from "../UnidadNegocio";
import type { EmpresaId, UnidadNegocioId } from "@/domain/shared/Ids";

export type NuevaUnidadNegocio = Pick<UnidadNegocio, "empresaId" | "codigo" | "nombre">;

/** Puerto de persistencia del contexto Organización. */
export interface OrganizacionRepository {
  /** Todas las unidades de negocio, activas y no, en orden de código. */
  listarUnidades(): Promise<readonly UnidadNegocio[]>;
  obtenerEmpresaUnica(): Promise<EmpresaId | null>;
  /** Devuelve null si la empresa ya tiene una unidad con ese código. */
  registrarUnidad(unidad: NuevaUnidadNegocio): Promise<UnidadNegocioId | null>;
  renombrarUnidad(id: UnidadNegocioId, nombre: string): Promise<boolean>;
  desactivarUnidad(id: UnidadNegocioId): Promise<boolean>;
}
