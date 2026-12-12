import type { ContextoUsuario } from "./ContextoUsuario";
import type { Autenticacion } from "./Autenticacion";
import { admiteSesion, type LectorContextoUsuario } from "./ResolverSesion";

export type ResultadoInicioSesion =
  | { readonly tipo: "ok"; readonly usuario: ContextoUsuario }
  | { readonly tipo: "datos" }
  | { readonly tipo: "credenciales" }
  | { readonly tipo: "sin-acceso" };

/**
 * UC-01. Autentica con el proveedor y, antes de dar por buena la sesión,
 * vuelve a cargar el usuario desde la base. Un usuario inactivo o sin perfil
 * activo no entra, aunque Auth haya aceptado la contraseña (RN-AUT-02).
 */
export function crearIniciarSesion(autenticacion: Autenticacion, lector: LectorContextoUsuario) {
  return async (email: string, password: string): Promise<ResultadoInicioSesion> => {
    const correo = email.trim().toLowerCase();
    if (!correo || !password) return { tipo: "datos" };

    const id = await autenticacion.iniciarSesion(correo, password);
    if (!id) return { tipo: "credenciales" };

    const cargado = await lector.cargar(id, null);
    if (!cargado || !admiteSesion(cargado)) {
      await autenticacion.cerrarSesion();
      return { tipo: "sin-acceso" };
    }

    return { tipo: "ok", usuario: cargado.contexto };
  };
}
