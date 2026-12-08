import type { Repositorios, UnitOfWork } from "@/application/shared/UnitOfWork";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/**
 * Unidad de trabajo en memoria, para los tests de casos de uso. Entrega siempre
 * los mismos repositorios y recuerda con qué usuario se ejecutó cada trabajo.
 */
export class UnidadDeTrabajoMemoria implements UnitOfWork {
  readonly usuarios: ContextoUsuario[] = [];

  constructor(private readonly repositorios: Repositorios) {}

  async ejecutar<T>(usuario: ContextoUsuario, trabajo: (repos: Repositorios) => Promise<T>): Promise<T> {
    this.usuarios.push(usuario);
    return trabajo(this.repositorios);
  }
}
