import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { HorasAdicionalesVista } from "@/application/liquidacion/ConsultarHorasAdicionales";
import type { EmpleadoId } from "@/domain/shared/Ids";

type FilaCarga = {
  id: string;
  fecha: string;
  modo: "MINUTOS" | "TRAMO";
  minutos: number | null;
  tramoDesde: number | null;
  tramoHasta: number | null;
  motivo: string;
};

/**
 * Lectura de horas adicionales (UC-42). RLS recorta por alcance: RRHH y Admin
 * ven toda la empresa; un jefe, su unidad; el resto, ninguna fila.
 */
export class DrizzleLectorHorasAdicionales {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultar(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<HorasAdicionalesVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [empleado] = await tx.execute<{ legajo: string; nombres: string; apellido: string }>(sql`
        select legajo, nombres, apellido from public.empleados where id = ${empleadoId}::bigint`);
      if (!empleado) return null;
      const cargas = await tx.execute<FilaCarga>(sql`
        select id::text as "id", fecha::text as "fecha", modo,
          minutos, tramo_desde as "tramoDesde", tramo_hasta as "tramoHasta", motivo
        from public.horas_adicionales
        where empleado_id = ${empleadoId}::bigint
        order by fecha desc, id desc`);
      return {
        empleadoId,
        legajo: empleado.legajo,
        nombreCompleto: `${empleado.nombres} ${empleado.apellido}`,
        cargas: cargas.map((carga) => ({
          id: Number(carga.id),
          fecha: carga.fecha,
          modo: carga.modo,
          minutos: carga.minutos,
          tramo: carga.tramoDesde !== null && carga.tramoHasta !== null
            ? { desde: carga.tramoDesde, hasta: carga.tramoHasta }
            : null,
          motivo: carga.motivo,
        })),
      };
    });
  }
}
