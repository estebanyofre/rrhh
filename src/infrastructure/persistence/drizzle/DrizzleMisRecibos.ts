import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ReciboVista } from "@/application/liquidacion/ConsultarMisRecibos";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/**
 * TK-74 · UC-38: la lectura pasa por `private.mis_recibos`, que suma el
 * empleador y el CUIT (art. 138) y el estado de emisión/entrega vigente.
 */
export class DrizzleMisRecibos {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  consultar(actor: ContextoUsuario) {
    return this.buscar(actor);
  }

  /** UC-38: una línea propia pagada; cualquier otra devuelve null (la ruta responde 404). */
  obtener(actor: ContextoUsuario, lineaId: number) {
    return this.buscar(actor, lineaId);
  }

  private buscar(actor: ContextoUsuario): Promise<ReciboVista[]>;
  private buscar(actor: ContextoUsuario, lineaId: number): Promise<ReciboVista | null>;
  private async buscar(actor: ContextoUsuario, lineaId?: number): Promise<ReciboVista[] | ReciboVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ recibos: ReciboVista[] }>(sql`
        select private.mis_recibos(${lineaId === undefined ? null : lineaId}::bigint) as recibos
      `);
      const recibos = fila?.recibos ?? [];
      return lineaId === undefined ? recibos : (recibos[0] ?? null);
    });
  }
}
