import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ActorMcpAutenticado } from "@/infrastructure/mcp/manejadorMcp";

const PETICIONES_POR_MINUTO = 120;

export class DrizzleActividadMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "execute">) {}

  async admitir({ actor, conexionId }: ActorMcpAutenticado): Promise<boolean> {
    const [fila] = await this.db.execute<{ admitida: boolean }>(sql`
      select private.admitir_peticion_mcp(
        ${conexionId}::bigint, ${actor.id}::uuid, ${actor.empresaId}::bigint, ${PETICIONES_POR_MINUTO}::integer
      ) as admitida
    `);
    return fila?.admitida === true;
  }

  async auditar(
    { actor, conexionId }: ActorMcpAutenticado,
    operacion: string,
    resultado: string,
    correlacion: string,
  ): Promise<boolean> {
    const [fila] = await this.db.execute<{ auditada: boolean }>(sql`
      select private.auditar_operacion_mcp(
        ${conexionId}::bigint, ${actor.id}::uuid, ${actor.empresaId}::bigint,
        ${operacion}, ${resultado}, ${correlacion}::uuid
      ) as auditada
    `);
    return fila?.auditada === true;
  }
}
