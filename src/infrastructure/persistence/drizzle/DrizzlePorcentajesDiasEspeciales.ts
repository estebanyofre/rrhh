import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  PorcentajeDiaEspecialVista,
  RegistroPorcentajesDiasEspeciales,
} from "@/application/liquidacion/PagoDiasEspeciales";
import type { PorcentajeDiaEspecialNuevo } from "@/domain/liquidacion/PagoDiasEspeciales";
import type { EmpresaId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";

/**
 * TK-103 · UC-101 (RN-LIQ-51): persistencia de los porcentajes de pago de días
 * especiales, con el mismo patrón que los recargos de horas (UC-43): cada
 * operación corre en una transacción con el usuario fijado y delega en las
 * funciones `private.*`, que vuelven a verificar permiso y vigencia.
 */
export class DrizzlePorcentajesDiasEspeciales implements RegistroPorcentajesDiasEspeciales {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: PorcentajeDiaEspecialNuevo): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_porcentaje_dia_especial(${datos.empresaId}::bigint,
          ${datos.caso}::public.dia_especial_caso, ${datos.milesimas}::int,
          ${datos.vigenteDesde}::date, ${datos.motivo ?? null}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado del porcentaje de día especial.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(
    actor: ContextoUsuario, empresaId: EmpresaId,
  ): Promise<readonly PorcentajeDiaEspecialVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        datos: {
          empresaId: number; caso: PorcentajeDiaEspecialVista["caso"]; milesimas: number;
          vigenteDesde: string; vigenteHasta: string | null; motivo: string | null;
        }[] | null;
      }>(sql`select private.porcentajes_dias_especiales(${empresaId}::bigint) as datos`);
      return (fila?.datos ?? []).map((p) => ({
        empresaId: Number(p.empresaId) as EmpresaId,
        caso: p.caso,
        milesimas: Number(p.milesimas),
        vigenteDesde: String(p.vigenteDesde),
        vigenteHasta: p.vigenteHasta === null ? null : String(p.vigenteHasta),
        motivo: p.motivo ?? null,
      }));
    });
  }
}
