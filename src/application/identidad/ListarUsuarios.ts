import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

export interface UsuarioResumen {
  readonly id: string;
  readonly nombre: string;
  readonly email: string;
  /** Perfil en la empresa activa (la membresia manda). */
  readonly perfil: CodigoPerfil;
  readonly unidades: readonly string[];
  /** Activo de la membresia en la empresa activa. */
  readonly activo: boolean;
  /** TK-39: PENDIENTE hasta que el invitado existente acepta. */
  readonly estado: string;
  readonly ultimoAccesoEn: string | null;
  /** TK-56: tiene el doble factor activo («Doble factor» en el listado). */
  readonly dobleFactorActivo: boolean;
}

export function crearListarUsuarios(lector: { listar(actor: ContextoUsuario): Promise<readonly UsuarioResumen[]> }) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "usuarios:administrar");
    if (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") throw new DomainError("AUT-SIN-PERMISO");
    return lector.listar(actor);
  };
}
