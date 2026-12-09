import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { RegistroPerfilYAlcance } from "@/application/identidad/ModificarPerfilYAlcance";
import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";

export class DrizzlePerfilYAlcance implements RegistroPerfilYAlcance {
  constructor(private readonly db: PostgresJsDatabase) {}

  async leerUnidades(actor: UsuarioId, objetivo: UsuarioId): Promise<readonly number[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor}, true)`);
      const [fila] = await tx.execute<{ unidades: string[] | null }>(sql`
        select private.alcance_para_editar(${objetivo}::uuid)::text[] as unidades
      `);
      if (!fila?.unidades) throw new DomainError("AUT-SIN-PERMISO");
      return fila.unidades.map(Number);
    });
  }

  async guardar(...[actor, usuario, perfil, unidades]: Parameters<RegistroPerfilYAlcance["guardar"]>) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor}, true)`);
      const ids = sql.join(unidades.map((unidad) => sql`${unidad}::bigint`), sql`, `);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.modificar_perfil_y_alcance(${usuario}::uuid, ${perfil}, array[${ids}]::bigint[]) as error
      `);
      if (fila?.error) throw new DomainError(fila.error);
    });
  }
}
