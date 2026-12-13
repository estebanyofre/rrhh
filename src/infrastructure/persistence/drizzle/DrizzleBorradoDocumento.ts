import { sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DocumentoParaBorrar, RegistroBorradoDocumento } from "@/application/shared/BorrarDocumento";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export class DrizzleBorradoDocumento implements RegistroBorradoDocumento {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async preparar(actor: ContextoUsuario, { tipo, objetivo, documento }: DocumentoParaBorrar, motivo: string) {
    const fila = await this.consultar<{ ruta: string | null; error: string | null }>(actor, sql`
      select * from private.preparar_borrado_documento(${tipo}, ${objetivo}::bigint, ${documento}::bigint, ${motivo})
    `);
    if (!fila) throw new Error("No se obtuvo el resultado de la preparación del borrado.");
    return fila;
  }

  async confirmar(actor: ContextoUsuario, { tipo, objetivo, documento }: DocumentoParaBorrar) {
    const fila = await this.consultar<{ confirmado: boolean }>(actor, sql`
      select private.confirmar_borrado_documento(${tipo}, ${objetivo}::bigint, ${documento}::bigint) as confirmado
    `);
    return fila?.confirmado === true;
  }

  private consultar<Fila extends Record<string, unknown>>(actor: ContextoUsuario, consulta: SQL) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<Fila>(consulta);
      return fila;
    });
  }
}
