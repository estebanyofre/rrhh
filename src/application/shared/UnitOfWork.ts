import type { ContextoUsuario } from "./ContextoUsuario";
import type { OrganizacionRepository } from "@/domain/organizacion/repositories/OrganizacionRepository";

/**
 * Repositorios disponibles dentro de una unidad de trabajo. Solo se listan
 * puertos: la implementación la elige quien crea la unidad de trabajo.
 */
export interface Repositorios {
  readonly organizacion: OrganizacionRepository;
}

/**
 * Unidad de trabajo. `ejecutar` corre `trabajo` en una sola transacción, con el
 * usuario fijado como contexto de la base (para RLS), y confirma o revierte.
 * O se aplica entero o no se aplica.
 */
export interface UnitOfWork {
  ejecutar<T>(usuario: ContextoUsuario, trabajo: (repos: Repositorios) => Promise<T>): Promise<T>;
}
