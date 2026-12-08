import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Repositorios, UnitOfWork } from "@/application/shared/UnitOfWork";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

type Transaccion = Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0];

/**
 * El contexto debe provenir de una sesión verificada por el servidor.
 * La variable de sesión no es, por sí sola, una prueba de identidad.
 */
export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(
    private readonly db: PostgresJsDatabase,
    private readonly crearRepositorios: (tx: Transaccion) => Repositorios,
  ) {}

  async ejecutar<T>(usuario: ContextoUsuario, trabajo: (repos: Repositorios) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${usuario.id}, true)`);
      return trabajo(this.crearRepositorios(tx));
    });
  }
}
