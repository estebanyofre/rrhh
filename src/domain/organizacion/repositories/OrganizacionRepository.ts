import type { Empresa } from "../Empresa";
import type { UnidadNegocio } from "../UnidadNegocio";
import type { EmpresaId, UnidadNegocioId } from "@/domain/shared/Ids";

export type NuevaUnidadNegocio = Pick<UnidadNegocio, "empresaId" | "codigo" | "nombre">;

/** Datos comerciales que la pantalla de configuración edita. */
export type DatosEmpresa = Pick<Empresa, "nombre" | "razonSocial" | "cuit" | "nombreFantasia">;

/** Puerto de persistencia del contexto Organización. */
export interface OrganizacionRepository {
  /** Todas las unidades de negocio, activas y no, en orden de código. */
  listarUnidades(): Promise<readonly UnidadNegocio[]>;
  obtenerEmpresaUnica(): Promise<EmpresaId | null>;
  /** La empresa única con todos sus datos, o null si no hay exactamente una. */
  obtenerEmpresa(): Promise<Empresa | null>;
  /** Da de alta la primera empresa. Devuelve null si ya hay una configurada. */
  registrarEmpresa(datos: DatosEmpresa): Promise<EmpresaId | null>;
  /** Edita los datos comerciales. Devuelve false si no hay exactamente una. */
  editarEmpresa(datos: DatosEmpresa): Promise<boolean>;
  /** Fija o quita el logo. Devuelve false si no hay exactamente una. */
  fijarLogo(ruta: string | null): Promise<boolean>;
  /** Devuelve null si la empresa ya tiene una unidad con ese código. */
  registrarUnidad(unidad: NuevaUnidadNegocio): Promise<UnidadNegocioId | null>;
  renombrarUnidad(id: UnidadNegocioId, nombre: string): Promise<boolean>;
  desactivarUnidad(id: UnidadNegocioId): Promise<boolean>;
}
