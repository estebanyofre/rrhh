import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

/** Transacción de Drizzle que reciben los repositorios. */
export type Transaccion = Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0];
