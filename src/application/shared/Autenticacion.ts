import type { UsuarioId } from "@/domain/shared/Ids";

/**
 * Puerto de autenticación. La implementación concreta vive en infraestructura;
 * el dominio y los casos de uso no conocen Supabase Auth.
 */
export interface Autenticacion {
  /** Verifica las credenciales y devuelve el usuario de Auth, o `null`. */
  iniciarSesion(email: string, password: string): Promise<UsuarioId | null>;
  cerrarSesion(): Promise<void>;
  /** Consume el token del correo de invitación o recuperación. */
  verificarInvitacion(tokenHash: string, tipo: "invite" | "recovery"): Promise<boolean>;
  actualizarPassword(password: string): Promise<boolean>;
  /**
   * Pide el correo de recuperación (UC-59). Devuelve `false` si el proveedor
   * no pudo enviarlo; quien llama no debe distinguir el motivo (RN-AUT-16).
   */
  solicitarRecuperacion(email: string): Promise<boolean>;
}
