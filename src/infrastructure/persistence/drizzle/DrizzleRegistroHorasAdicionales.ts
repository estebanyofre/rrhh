import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  RegistroHorasAdicionales, RegistroHorasAdicionalesMcp, ResultadoCargaHorasAdicionalesMcp,
} from "@/application/liquidacion/CargarHorasAdicionales";
import { idDe } from "@/domain/shared/Ids";
import type { HorasAdicionalesNuevas } from "@/domain/liquidacion/HorasAdicionales";
import { DomainError } from "@/domain/shared/DomainError";

/**
 * Persistencia de horas adicionales (UC-42). La escritura pasa por una
 * función `private` transaccional que repite permiso y alcance, rechaza la
 * carga idéntica por reintento y el solape de tramos de una fecha.
 */
export class DrizzleRegistroHorasAdicionales implements RegistroHorasAdicionales, RegistroHorasAdicionalesMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: HorasAdicionalesNuevas): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_horas_adicionales(${datos.empleadoId}::bigint, ${datos.fecha}::date,
          ${datos.modo}, ${datos.minutos}::smallint, ${datos.tramo?.desde ?? null}::smallint,
          ${datos.tramo?.hasta ?? null}::smallint, ${datos.motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de horas adicionales.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: HorasAdicionalesNuevas,
  ): Promise<ResultadoCargaHorasAdicionalesMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; fecha: string | Date | null; modo: string | null;
        minutos: number | null; tramo_desde: number | null; tramo_hasta: number | null;
      }>(sql`
        select * from private.guardar_horas_adicionales_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.empleadoId}::bigint, ${datos.fecha}::date,
          ${datos.modo}, ${datos.minutos}::smallint, ${datos.tramo?.desde ?? null}::smallint,
          ${datos.tramo?.hasta ?? null}::smallint, ${datos.motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga MCP de horas adicionales.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || !fila.fecha || !fila.modo) {
        throw new Error("La carga MCP de horas adicionales no devolvió la carga guardada.");
      }
      return {
        id: Number(fila.id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        fecha: fila.fecha instanceof Date ? fila.fecha.toISOString().slice(0, 10) : String(fila.fecha),
        modo: fila.modo === "TRAMO" ? "TRAMO" : "MINUTOS",
        minutos: fila.minutos === null ? null : Number(fila.minutos),
        tramo: fila.tramo_desde === null || fila.tramo_hasta === null
          ? null
          : { desde: Number(fila.tramo_desde), hasta: Number(fila.tramo_hasta) },
        repetida: fila.repetida === true,
      };
    });
  }
}
