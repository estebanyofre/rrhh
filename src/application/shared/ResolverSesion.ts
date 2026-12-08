import type { UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "./ContextoUsuario";

/** Verifica la sesión con el proveedor de identidad, no con datos del cliente. */
export interface VerificadorSesion {
  verificar(): Promise<UsuarioId | null>;
}

/** Carga el estado y los permisos actuales desde una fuente de confianza. */
export interface LectorContextoUsuario {
  cargar(id: UsuarioId): Promise<{
    contexto: ContextoUsuario;
    activo: boolean;
    perfilActivo: boolean;
  } | null>;
}

export function crearResolverSesion(verificador: VerificadorSesion, lector: LectorContextoUsuario) {
  return async (): Promise<ContextoUsuario | null> => {
    const id = await verificador.verificar();
    if (!id) return null;
    const usuario = await lector.cargar(id);
    if (!usuario || !usuario.activo || !usuario.perfilActivo || usuario.contexto.id !== id) return null;
    return usuario.contexto;
  };
}
