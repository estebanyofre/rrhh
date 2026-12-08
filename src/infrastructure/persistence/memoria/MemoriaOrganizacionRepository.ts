import type { OrganizacionRepository } from "@/domain/organizacion/repositories/OrganizacionRepository";
import type { UnidadNegocio } from "@/domain/organizacion/UnidadNegocio";

/**
 * Adaptador en memoria del puerto de Organización, para los tests de casos de
 * uso. Ignora la transacción: en memoria no hay nada que revertir.
 */
export class MemoriaOrganizacionRepository implements OrganizacionRepository {
  /** Cuántas veces se leyó. Permite verificar que un rechazo ocurrió antes de leer. */
  lecturas = 0;

  constructor(private readonly unidades: readonly UnidadNegocio[] = []) {}

  async listarUnidades(): Promise<readonly UnidadNegocio[]> {
    this.lecturas += 1;
    return [...this.unidades];
  }
}
