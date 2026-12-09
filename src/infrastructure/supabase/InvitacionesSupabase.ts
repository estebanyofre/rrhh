import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProveedorInvitaciones } from "@/application/identidad/InvitarUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { uuidDe, type UsuarioId } from "@/domain/shared/Ids";

export class InvitacionesSupabase implements ProveedorInvitaciones {
  constructor(
    private readonly admin: Pick<SupabaseClient["auth"]["admin"], "inviteUserByEmail" | "deleteUser">,
    private readonly destino: string,
  ) {}

  async invitar(email: string): Promise<UsuarioId> {
    const { data, error } = await this.admin.inviteUserByEmail(email, { redirectTo: this.destino });
    if (error?.code === "email_exists" || error?.code === "user_already_exists") {
      throw new DomainError("USR-EMAIL-DUPLICADO");
    }
    if (error || !data.user) throw new Error("Supabase Auth no pudo emitir la invitación", { cause: error });
    return uuidDe<"Usuario">(data.user.id);
  }

  async eliminarInvitacion(id: UsuarioId): Promise<void> {
    const { error } = await this.admin.deleteUser(id);
    if (error) throw new Error("Supabase Auth no pudo revertir la invitación", { cause: error });
  }
}
