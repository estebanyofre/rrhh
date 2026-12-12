import { eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { empresas } from "./schema/organizacion";

/**
 * Lector de la empresa activa para toda la aplicación autenticada: el nombre
 * que muestra el encabezado no exige el permiso de administración, solo una
 * sesión activa. TK-39: es la empresa de la membresía en uso, y cuenta las
 * membresías activas para ofrecer el cambio de empresa cuando hay más de una.
 */
export class DrizzleLectorEmpresa {
  constructor(private readonly db: PostgresJsDatabase) {}

  async nombre(actor: ContextoUsuario): Promise<string | null> {
    return (await this.resumen(actor)).nombre;
  }

  async resumen(actor: ContextoUsuario): Promise<{ nombre: string | null; membresiasActivas: number }> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const nombre = actor.empresaId === null
        ? null
        : (await tx.select({ nombre: empresas.nombre }).from(empresas)
            .where(eq(empresas.id, actor.empresaId)).limit(1))[0]?.nombre ?? null;
      const [conteo] = await tx.execute<{ cantidad: string | number }>(sql`
        select count(*)::text as cantidad from private.mis_empresas()
        where estado = 'ACTIVA' and empresa_activa
      `);
      return { nombre, membresiasActivas: Number(conteo?.cantidad ?? 0) };
    });
  }
}
