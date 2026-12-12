import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId } from "@/domain/shared/Ids";
import type { TramoEscalaAntiguedad } from "@/domain/vacaciones/services/CalcularDiasVacaciones";
import { DrizzleOrganizacionRepository } from "./DrizzleOrganizacionRepository";

export class DrizzleRegistroEscalasAntiguedad {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultar(actor: ContextoUsuario) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const empresa = await new DrizzleOrganizacionRepository(tx).obtenerEmpresaUnica();
      if (!empresa) return null;
      const escala = await tx.execute<{ [Campo in keyof TramoEscalaAntiguedad]: TramoEscalaAntiguedad[Campo] }>(sql`
        select * from private.consultar_escala_antiguedad(${empresa}::bigint)
      `);
      return { empresa, escala: [...escala] };
    });
  }

  async reemplazar(actor: ContextoUsuario, empresa: EmpresaId, escala: readonly TramoEscalaAntiguedad[]): Promise<void> {
    const tramos = escala.map(({ aniosDesde, aniosHasta, dias }) => ({
      anios_desde: aniosDesde, anios_hasta: aniosHasta, dias,
    }));
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.reemplazar_escala_antiguedad(${empresa}::bigint, ${JSON.stringify(tramos)}::jsonb) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado del reemplazo de escala");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }
}
