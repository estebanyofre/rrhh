import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProveedorInvitaciones } from "@/application/identidad/InvitarUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { uuidDe, type UsuarioId } from "@/domain/shared/Ids";

export class InvitacionesSupabase implements ProveedorInvitaciones {
  constructor(
    private readonly admin: Pick<
      SupabaseClient["auth"]["admin"], "createUser" | "generateLink" | "inviteUserByEmail" | "deleteUser"
    >,
    private readonly destino: string,
  ) {}

  /**
   * Dos flujos: con correo se envía la invitación por SMTP (sujeta al límite
   * del plan gratuito); sin correo se crea el usuario confirmado y se genera
   * un enlace de un solo uso para compartir a mano.
   */
  async invitar(email: string, enviarCorreo = false): Promise<{ id: UsuarioId; enlace: string | undefined }> {
    if (enviarCorreo) {
      const { data, error } = await this.admin.inviteUserByEmail(email, { redirectTo: this.destino });
      if (error?.code === "email_exists" || error?.code === "user_already_exists") {
        throw new DomainError("USR-EMAIL-DUPLICADO");
      }
      if (error?.code === "over_email_send_rate_limit") throw new DomainError("USR-CORREO-LIMITADO");
      if (error?.code === "email_address_invalid") throw new DomainError("USR-EMAIL-INVALIDO");
      if (error || !data.user) throw new Error("Supabase Auth no pudo emitir la invitación", { cause: error });
      return { id: uuidDe<"Usuario">(data.user.id), enlace: undefined };
    }
    const { data, error } = await this.admin.createUser({
      email, password: crypto.randomUUID(), email_confirm: true,
    });
    if (error?.code === "email_exists" || error?.code === "user_already_exists") {
      throw new DomainError("USR-EMAIL-DUPLICADO");
    }
    if (error || !data.user) throw new Error("Supabase Auth no pudo crear el usuario", { cause: error });

    // El enlace de tipo invite solo aplica a usuarios inexistentes: para el
    // usuario recién creado se genera uno de recuperación, que abre sesión
    // para crear la contraseña sin enviar correo.
    try {
      const enlace = await this.enlaceRecuperacion(email);
      return { id: uuidDe<"Usuario">(data.user.id), enlace };
    } catch (error) {
      await this.admin.deleteUser(data.user.id).catch(() => undefined);
      throw error;
    }
  }

  /**
   * UC-60 (TK-41): enlace de recuperación de un solo uso para un usuario que
   * ya existe, generado con la clave secreta y sin enviar correo. El enlace
   * abre sesión para crear la contraseña nueva (paso final en /auth/aceptar).
   */
  async enlaceRecuperacion(email: string): Promise<string> {
    const enlace = await this.admin.generateLink({
      type: "recovery", email, options: { redirectTo: this.destino },
    });
    const token = enlace.data?.properties?.hashed_token;
    if (enlace.error || !token) {
      throw new Error("Supabase Auth no pudo generar el enlace de recuperación", { cause: enlace.error });
    }
    return `${this.destino}?token_hash=${token}&type=recovery`;
  }

  async eliminarInvitacion(id: UsuarioId): Promise<void> {
    const { error } = await this.admin.deleteUser(id);
    if (error) throw new Error("Supabase Auth no pudo revertir la invitación", { cause: error });
  }
}
