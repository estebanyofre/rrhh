import type { Autenticacion } from "@/application/shared/Autenticacion";
import { esUuid, uuidDe, type UsuarioId } from "@/domain/shared/Ids";

interface AuthSupabase {
  signInWithPassword(credenciales: { email: string; password: string }): Promise<{
    data: { user: { id: string } | null };
    error: unknown;
  }>;
  signOut(): Promise<{ error: unknown }>;
  verifyOtp(parametros: { token_hash: string; type: "invite" | "recovery" }): Promise<{ error: unknown }>;
  updateUser(atributos: { password: string }): Promise<{ error: unknown }>;
  resetPasswordForEmail(email: string, opciones: { redirectTo: string }): Promise<{ data: unknown; error: unknown }>;
}

/** Adaptador de Supabase Auth. Se crea por petición con el cliente de cookies. */
export class AutenticacionSupabase implements Autenticacion {
  constructor(
    private readonly auth: AuthSupabase,
    /** Destino del enlace de recuperación (TK-41): `${APP_URL}/auth/aceptar`. */
    private readonly destinoRecuperacion: string = "",
  ) {}

  async iniciarSesion(email: string, password: string): Promise<UsuarioId | null> {
    const { data, error } = await this.auth.signInWithPassword({ email, password });
    if (error || !data.user || !esUuid(data.user.id)) return null;
    return uuidDe<"Usuario">(data.user.id);
  }

  async cerrarSesion(): Promise<void> {
    await this.auth.signOut();
  }

  async verificarInvitacion(tokenHash: string, tipo: "invite" | "recovery"): Promise<boolean> {
    const { error } = await this.auth.verifyOtp({ token_hash: tokenHash, type: tipo });
    return !error;
  }

  async actualizarPassword(password: string): Promise<boolean> {
    const { error } = await this.auth.updateUser({ password });
    return !error;
  }

  async solicitarRecuperacion(email: string): Promise<boolean> {
    if (!this.destinoRecuperacion) return false;
    const { error } = await this.auth.resetPasswordForEmail(email, { redirectTo: this.destinoRecuperacion });
    return !error;
  }
}
