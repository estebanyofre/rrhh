import type { ContextoUsuario } from "./ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPermiso } from "@/domain/identidad/Permiso";
import type { UnidadNegocioId } from "@/domain/shared/Ids";

/**
 * Autorización. Funciones puras: reciben el usuario y el recurso, y lanzan
 * `DomainError` cuando no corresponde. Todo caso de uso las invoca antes de
 * leer o escribir nada (RN-AUT-03 y RN-AUT-04).
 */

/**
 * RN-AUT-22 (TK-56): una sesión pendiente de doble factor no ejecuta
 * operaciones. Solo puede completar la verificación (UC-66/UC-67, que no
 * pasan por esta barrera) o cerrar sesión. Va antes que el permiso.
 */
export function exigirSesionVerificada(usuario: ContextoUsuario): void {
  if (!usuario.sesionVerificada) {
    throw new DomainError("AUT-SESION-PENDIENTE", { usuarioId: usuario.id });
  }
}

/**
 * RN-AUT-12 (TK-39): los permisos de empresa solo existen con una empresa
 * activa. El super admin (plataforma) no tiene permisos de empresa aunque
 * su conjunto los trajera.
 */
export function exigirEmpresaActiva(usuario: ContextoUsuario): void {
  exigirSesionVerificada(usuario);
  if (usuario.esSuperAdmin || usuario.empresaId === null) {
    throw new DomainError("AUT-SIN-EMPRESA", { usuarioId: usuario.id });
  }
}

/** Barrera de plataforma: solo el super admin (TK-39). */
export function exigirPlataforma(usuario: ContextoUsuario): void {
  exigirSesionVerificada(usuario);
  if (!usuario.esSuperAdmin) {
    throw new DomainError("AUT-SIN-PERMISO", { usuarioId: usuario.id });
  }
}

export function exigirPermiso(usuario: ContextoUsuario, permiso: CodigoPermiso): void {
  exigirEmpresaActiva(usuario);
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
