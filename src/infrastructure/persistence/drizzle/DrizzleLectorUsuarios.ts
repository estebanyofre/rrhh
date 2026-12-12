import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { UsuarioResumen } from "@/application/identidad/ListarUsuarios";
import { esCodigoDePerfil } from "@/domain/identidad/Perfil";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export class DrizzleLectorUsuarios {
  constructor(private readonly db: PostgresJsDatabase) {}

  async listar(actor: ContextoUsuario): Promise<readonly UsuarioResumen[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const filas = await tx.execute<Omit<UsuarioResumen, "perfil" | "ultimoAccesoEn" | "dobleFactorActivo"> & {
        perfil: string; ultimo_acceso_en: string | null; doble_factor_activo: boolean;
      }>(sql`select * from private.listar_usuarios()`);
      return filas.map(({ perfil, ultimo_acceso_en, doble_factor_activo, ...usuario }) => {
        if (!esCodigoDePerfil(perfil)) throw new Error("Perfil de usuario desconocido");
        return { ...usuario, perfil, ultimoAccesoEn: ultimo_acceso_en, dobleFactorActivo: doble_factor_activo === true };
      });
    });
  }
}
