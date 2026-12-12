import type { DatosEmpresa, NuevaUnidadNegocio, OrganizacionRepository } from "@/domain/organizacion/repositories/OrganizacionRepository";
import type { Empresa } from "@/domain/organizacion/Empresa";
import type { UnidadNegocio } from "@/domain/organizacion/UnidadNegocio";
import { empresaId, idDe, type EmpresaId, type UnidadNegocioId } from "@/domain/shared/Ids";

/**
 * Adaptador en memoria del puerto de Organización, para los tests de casos de
 * uso. Ignora la transacción: en memoria no hay nada que revertir.
 */
export class MemoriaOrganizacionRepository implements OrganizacionRepository {
  /** Cuántas veces se leyó. Permite verificar que un rechazo ocurrió antes de leer. */
  lecturas = 0;

  private readonly unidades: UnidadNegocio[];
  private empresa: Empresa | null;

  constructor(unidades: readonly UnidadNegocio[] = [], empresa: Empresa | null = null) {
    this.unidades = [...unidades];
    this.empresa = empresa;
  }

  async obtenerEmpresaUnica() {
    return this.empresa ? this.empresa.id : null;
  }

  async obtenerEmpresa(): Promise<Empresa | null> {
    this.lecturas += 1;
    return this.empresa;
  }

  async registrarEmpresa(datos: DatosEmpresa): Promise<EmpresaId | null> {
    if (this.empresa) return null;
    this.empresa = {
      id: empresaId(1),
      nombre: datos.nombre,
      razonSocial: datos.razonSocial,
      cuit: datos.cuit,
      nombreFantasia: datos.nombreFantasia,
      activa: true,
      logoPath: null,
      baseDiasMes: 30,
      umbralGrupoKpi: 3,
      umbralSancionesRiesgo: 3,
    };
    return this.empresa.id;
  }

  async editarEmpresa(datos: DatosEmpresa): Promise<boolean> {
    if (!this.empresa) return false;
    this.empresa = { ...this.empresa, ...datos };
    return true;
  }

  async fijarLogo(ruta: string | null): Promise<boolean> {
    if (!this.empresa) return false;
    this.empresa = { ...this.empresa, logoPath: ruta };
    return true;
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
