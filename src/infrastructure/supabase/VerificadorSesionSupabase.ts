import type { VerificadorSesion } from "@/application/shared/ResolverSesion";
import { esUuid, uuidDe, type UsuarioId } from "@/domain/shared/Ids";

interface AuthSupabase {
  getUser(): Promise<{
    data: { user: { id: string } | null };
    error: unknown;
  }>;
}

/** Se crea por petición con el cliente de servidor que contiene sus cookies. */
export class VerificadorSesionSupabase implements VerificadorSesion {
  constructor(private readonly auth: AuthSupabase) {}

  async verificar(): Promise<UsuarioId | null> {
    // getUser consulta Auth; nunca confiamos en el usuario leído de getSession.
    const { data, error } = await this.auth.getUser();
    if (error || !data.user || !esUuid(data.user.id)) return null;
    return uuidDe<"Usuario">(data.user.id);
  }
}
