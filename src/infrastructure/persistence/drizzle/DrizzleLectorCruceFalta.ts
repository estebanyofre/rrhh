import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { DatosFaltaYLegajo } from "@/application/disciplina/CruceDeFalta";
import type { EstadoJustificacionDeFalta } from "@/domain/disciplina/FaltaContraJornada";
import { DrizzleLectorHorarios } from "./DrizzleLectorHorarios";
import type { IdDe } from "@/domain/shared/Ids";

/**
 * Datos para el cruce de una falta con la jornada (UC-19 · M2.2): la falta
 * (RLS de faltas) y el legajo con sus fechas activas y horarios, reusando el
 * lector de horarios. Nulo si la falta no es visible para el actor.
 */
export class DrizzleLectorCruceFalta {
  constructor(
    private readonly db: Pick<PostgresJsDatabase, "transaction">,
    private readonly horarios: Pick<DrizzleLectorHorarios, "datosParaCalcular">,
  ) {}

  async datosParaCruce(actor: ContextoUsuario, faltaId: IdDe<"Falta">): Promise<DatosFaltaYLegajo | null> {
    // Dos lecturas secuenciales: anidar transacciones en la misma conexión
    // (pool de una sola conexión en pruebas) se bloquearía.
    const falta = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        empleadoId: string;
        fechaDesde: string;
        fechaHasta: string;
        descuentaSueldo: boolean;
        estadoJustificacion: EstadoJustificacionDeFalta;
      }>(sql`
        select empleado_id::text as "empleadoId", fecha_desde::text as "fechaDesde",
          fecha_hasta::text as "fechaHasta", descuenta_sueldo as "descuentaSueldo",
          estado_justificacion as "estadoJustificacion"
        from private.falta_para_cruce(${faltaId}::bigint)`);
      return fila ?? null;
    });
    if (!falta) return null;
    const empleadoId = Number(falta.empleadoId);
    const legajo = await this.horarios.datosParaCalcular(actor, empleadoId as never);
    if (!legajo) return null;
    return {
      falta: {
        faltaId: Number(faltaId),
        fechaDesde: falta.fechaDesde,
        fechaHasta: falta.fechaHasta,
        descuentaSueldo: falta.descuentaSueldo,
        estadoJustificacion: falta.estadoJustificacion,
      },
      legajo,
    };
  }
}
