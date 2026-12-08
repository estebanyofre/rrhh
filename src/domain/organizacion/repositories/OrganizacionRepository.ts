import type { UnidadNegocio } from "../UnidadNegocio";

/** Puerto de persistencia del contexto Organización. */
export interface OrganizacionRepository {
  /** Todas las unidades de negocio, activas y no, en orden de código. */
  listarUnidades(): Promise<readonly UnidadNegocio[]>;
}
