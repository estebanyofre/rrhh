import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

/** Emisor del enlace de recuperación para un usuario que ya existe (UC-60). */
export interface ProveedorEnlaceRecuperacion {
  enlaceRecuperacion(email: string): Promise<string>;
}

/**
 * Resuelve el correo del objetivo: solo si es miembro de la empresa activa
 * del operador. Devuelve `null` en cualquier otro caso (UC-60, RN-AUT-04);
 * la base vuelve a comprobar permiso y membresía (03-der).
 */
export interface RegistroRecuperacion {
  correoDeMiembro(actor: ContextoUsuario, objetivo: UsuarioId): Promise<string | null>;
}

/**
 * UC-60 (TK-41): un ADMIN o RRHH de la empresa genera un enlace de un solo
 * uso para que otra persona restablezca su contraseña. La clave es global
 * (RN-AUT-15): el enlace la cambia para todas las empresas del usuario,
 * pero no activa ni acepta membresía alguna.
 */
export function crearGenerarRecuperacion(
  proveedor: ProveedorEnlaceRecuperacion,
  registro: RegistroRecuperacion,
) {
  return async (actor: ContextoUsuario, objetivo: UsuarioId): Promise<string> => {
    exigirPermiso(actor, "usuarios:administrar");
    if (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") {
      throw new DomainError("AUT-SIN-PERMISO", { permiso: "usuarios:administrar" });
    }
    const email = await registro.correoDeMiembro(actor, objetivo);
    if (!email) throw new DomainError("USR-NO-MIEMBRO");
    return proveedor.enlaceRecuperacion(email);
  };
}
