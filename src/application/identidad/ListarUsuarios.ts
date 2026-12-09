import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import type { UsuarioId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

export interface UsuarioResumen {
  readonly id: string;
  readonly nombre: string;
  readonly email: string;
  readonly perfil: CodigoPerfil;
  readonly unidades: readonly string[];
  readonly activo: boolean;
  readonly ultimoAccesoEn: string | null;
}

export function crearListarUsuarios(lector: { listar(actor: UsuarioId): Promise<readonly UsuarioResumen[]> }) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "usuarios:administrar");
    if (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") throw new DomainError("AUT-SIN-PERMISO");
    return lector.listar(actor.id);
  };
}
