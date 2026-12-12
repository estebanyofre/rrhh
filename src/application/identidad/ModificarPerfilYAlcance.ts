import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import type { UnidadNegocioId, UsuarioId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

export interface RegistroPerfilYAlcance {
  guardar(actor: ContextoUsuario, usuario: UsuarioId, perfil: CodigoPerfil, unidades: readonly UnidadNegocioId[]): Promise<void>;
}

export function exigirAdministrarPerfil(actor: ContextoUsuario): void {
  exigirPermiso(actor, "usuarios:administrar");
  if (actor.perfil !== "ADMIN") throw new DomainError("AUT-PERMISO-INSUFICIENTE");
}

export function crearModificarPerfilYAlcance(registro: RegistroPerfilYAlcance) {
  return async (actor: ContextoUsuario, usuario: UsuarioId, perfil: CodigoPerfil, unidades: readonly UnidadNegocioId[]) => {
    exigirAdministrarPerfil(actor);
    const alcance = perfil === "JEFE_UNIDAD" ? [...new Set(unidades)] : [];
    if (perfil === "JEFE_UNIDAD" && !alcance.length) throw new DomainError("USR-JEFE-SIN-UNIDAD");
    await registro.guardar(actor, usuario, perfil, alcance);
  };
}
