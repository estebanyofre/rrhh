import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { RegistroRecuperacion } from "@/application/identidad/GenerarRecuperacion";
import type { UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/**
 * UC-60 (TK-41): la base resuelve el correo del objetivo; nunca llega desde
 * el formulario. `private.correo_para_recuperacion()` vuelve a comprobar que
 * el operador sea ADMIN/RRHH activo con usuarios:administrar y que el
 * objetivo sea miembro de la empresa activa, y devuelve null si no.
 */
export class DrizzleCorreoRecuperacion implements RegistroRecuperacion {
  constructor(private readonly db: PostgresJsDatabase) {}

  async correoDeMiembro(actor: ContextoUsuario, objetivo: UsuarioId): Promise<string | null> {
    const filas = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      return tx.execute<{ email: string | null }>(sql`
        select private.correo_para_recuperacion(${objetivo}::uuid) as email
      `);
    });
    return filas[0]?.email ?? null;
  }
}
