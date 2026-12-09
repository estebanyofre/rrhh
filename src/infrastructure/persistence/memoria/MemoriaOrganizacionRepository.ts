import type { NuevaUnidadNegocio, OrganizacionRepository } from "@/domain/organizacion/repositories/OrganizacionRepository";
import type { UnidadNegocio } from "@/domain/organizacion/UnidadNegocio";
import { idDe, type EmpresaId, type UnidadNegocioId } from "@/domain/shared/Ids";

/**
 * Adaptador en memoria del puerto de Organización, para los tests de casos de
 * uso. Ignora la transacción: en memoria no hay nada que revertir.
 */
export class MemoriaOrganizacionRepository implements OrganizacionRepository {
  /** Cuántas veces se leyó. Permite verificar que un rechazo ocurrió antes de leer. */
  lecturas = 0;

  private readonly unidades: UnidadNegocio[];

  constructor(unidades: readonly UnidadNegocio[] = [], private readonly empresa: EmpresaId | null = null) {
    this.unidades = [...unidades];
  }

  async obtenerEmpresaUnica() {
    return this.empresa;
  }

  async renombrarUnidad(id: UnidadNegocioId, nombre: string): Promise<boolean> {
    const indice = this.unidades.findIndex((unidad) => unidad.id === id);
    const anterior = this.unidades[indice];
    if (!anterior) return false;
    this.unidades[indice] = { ...anterior, nombre };
    return true;
  }

  async desactivarUnidad(id: UnidadNegocioId): Promise<boolean> {
    const indice = this.unidades.findIndex((unidad) => unidad.id === id);
    const anterior = this.unidades[indice];
    if (!anterior) return false;
    this.unidades[indice] = { ...anterior, activa: false };
    return true;
  }

  async registrarUnidad(unidad: NuevaUnidadNegocio) {
    if (this.unidades.some((existente) => existente.empresaId === unidad.empresaId && existente.codigo === unidad.codigo)) {
      return null;
    }
    const id = idDe<"UnidadNegocio">(this.unidades.reduce((max, existente) => Math.max(max, existente.id), 0) + 1);
    this.unidades.push({ ...unidad, id, activa: true });
    return id;
  }

  async listarUnidades(): Promise<readonly UnidadNegocio[]> {
    this.lecturas += 1;
    return [...this.unidades];
  }
}
