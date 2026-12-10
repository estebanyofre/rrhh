import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { empresas } from "./schema/organizacion";

/**
 * Lector de la empresa para toda la aplicación autenticada: el nombre que
 * muestra el encabezado no exige el permiso de administración, solo una
 * sesión activa.
 */
export class DrizzleLectorEmpresa {
  constructor(private readonly db: PostgresJsDatabase) {}

  async nombre(actor: ContextoUsuario): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.select({ nombre: empresas.nombre }).from(empresas).limit(1);
      return fila?.nombre ?? null;
    });
  }
}
