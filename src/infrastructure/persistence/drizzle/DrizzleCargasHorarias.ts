import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";
import type { EmpleadoHorarioVista } from "@/application/liquidacion/CargarHoras";

/** UC-29: carga y consulta de horas trabajadas por período. */
export class DrizzleCargasHorarias {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async cargar(
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, observaciones: string | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.cargar_horas(${empleadoId}::bigint, ${anio}::integer, ${mes}::integer,
          ${horas}::numeric, ${observaciones}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de horas.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultarPeriodo(actor: ContextoUsuario, anio: number, mes: number): Promise<readonly EmpleadoHorarioVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ datos: EmpleadoHorarioVista[] | null }>(sql`
        select private.horarios_del_periodo(${anio}::integer, ${mes}::integer) as datos
      `);
      return (fila?.datos ?? []).map((e) => ({
        empleadoId: Number(e.empleadoId), legajo: String(e.legajo),
        apellido: String(e.apellido), nombres: String(e.nombres), categoria: String(e.categoria),
        horas: e.horas === null || e.horas === undefined ? null : Number(e.horas),
        observaciones: e.observaciones ? String(e.observaciones) : null,
      }));
    });
  }
}
