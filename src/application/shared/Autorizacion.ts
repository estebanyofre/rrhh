import type { ContextoUsuario } from "./ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPermiso } from "@/domain/identidad/Permiso";
import type { UnidadNegocioId } from "@/domain/shared/Ids";

/**
 * Autorización. Funciones puras: reciben el usuario y el recurso, y lanzan
 * `DomainError` cuando no corresponde. Todo caso de uso las invoca antes de
 * leer o escribir nada (RN-AUT-03 y RN-AUT-04).
 */

export function exigirPermiso(usuario: ContextoUsuario, permiso: CodigoPermiso): void {
  if (!usuario.permisos.has(permiso)) {
    throw new DomainError("AUT-SIN-PERMISO", { permiso });
  }
}

export function exigirAlcanceSobreUnidad(usuario: ContextoUsuario, unidadId: UnidadNegocioId): void {
  if (usuario.alcance.tipo === "TODAS") return;
  if (!usuario.alcance.unidades.some((unidad) => unidad === unidadId)) {
    throw new DomainError("AUT-FUERA-DE-ALCANCE", { unidadId });
  }
}
