import type { UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "../shared/ContextoUsuario";
import { exigirAdministrarPerfil } from "./ModificarPerfilYAlcance";

export interface RegistroEstadoUsuario {
  guardar(actor: ContextoUsuario, usuario: UsuarioId, activo: boolean): Promise<void>;
}

export function crearCambiarEstadoUsuario(registro: RegistroEstadoUsuario) {
  return async (actor: ContextoUsuario, usuario: UsuarioId, activo: boolean): Promise<void> => {
    exigirAdministrarPerfil(actor);
    await registro.guardar(actor, usuario, activo);
  };
}
