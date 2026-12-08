import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

const globalParaDb = globalThis as unknown as {
  clienteRrhh?: ReturnType<typeof postgres>;
};

/**
 * Conexión de la aplicación como `rrhh_app`. El contexto de RLS se fija en
 * cada transacción, no en la conexión, así que el pool puede compartirse.
 */
export function obtenerDb(): PostgresJsDatabase {
  if (!globalParaDb.clienteRrhh) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL no está configurada");
    globalParaDb.clienteRrhh = postgres(url, { max: 10, prepare: false });
  }
  return drizzle(globalParaDb.clienteRrhh);
}
