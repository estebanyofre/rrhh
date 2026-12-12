import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { RegistroEstadoUsuario } from "@/application/identidad/CambiarEstadoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export class DrizzleEstadoUsuario implements RegistroEstadoUsuario {
  constructor(private readonly db: PostgresJsDatabase) {}

  async guardar(actor: ContextoUsuario, usuario: UsuarioId, activo: boolean): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.cambiar_estado_usuario(${usuario}::uuid, ${activo}::boolean) as error
      `);
      if (fila?.error) throw new DomainError(fila.error);
    });
  }
}
