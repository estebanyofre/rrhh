import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { FilaHorasPeriodo, LectorHorasTrabajadas } from "@/application/liquidacion/HorasTrabajadas";
import type { RecargoHorasNuevo } from "@/domain/liquidacion/RecargosHoras";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId, EmpleadoId } from "@/domain/shared/Ids";
import type { VigenciaHorario } from "@/domain/personal/Horario";

/**
 * Persistencia de UC-29 v2 y UC-43: los datos del período salen de una
 * función `private` con alcance (un jefe, su unidad), los recargos vigentes
 * de otra, y la carga se confirma o corrige con motivo y auditoría.
 */
export class DrizzleHorasTrabajadas implements LectorHorasTrabajadas {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async datosPeriodo(actor: ContextoUsuario, anio: number, mes: number): Promise<readonly FilaHorasPeriodo[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: FilaHorasPeriodo[] | null }>(sql`
        select private.datos_horas_periodo(${anio}::int, ${mes}::int) as datos`);
      return fila?.datos ?? [];
    });
  }

  async horariosDeEmpleado(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly VigenciaHorario[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: readonly VigenciaHorario[] | null }>(sql`
        select private.horarios_de_empleado(${empleadoId}::bigint) as datos`);
      return fila?.datos ?? [];
    });
  }

  async recargosVigentes(actor: ContextoUsuario, empresaId: number): Promise<readonly { tipo: "HABIL" | "SABADO" | "DOMINGO" | "FERIADO"; milesimas: number }[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: { tipo: "HABIL" | "SABADO" | "DOMINGO" | "FERIADO"; milesimas: number }[] | null }>(sql`
        select private.recargos_vigentes(${empresaId}::bigint) as datos`);
      return fila?.datos ?? [];
    });
  }

  async guardar(
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, motivo: string,
  ): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_carga_horas(${empleadoId}::bigint, ${anio}::int, ${mes}::int,
          ${horas}::numeric, ${motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de horas.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}

/** UC-43: persistencia de recargos con vigencia. */
export class DrizzleRecargosHoras {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: RecargoHorasNuevo): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_recargo_horas(${datos.empresaId}::bigint, ${datos.tipo},
          ${datos.milesimas}::int, ${datos.vigenteDesde}::date, ${datos.motivo ?? null}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado del recargo.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly RecargoHorasNuevo[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: { tipo: RecargoHorasNuevo["tipo"]; milesimas: number; vigenteDesde: string }[] | null }>(sql`
        select private.recargos_vigentes(${empresaId}::bigint) as datos`);
      return (fila?.datos ?? []).map((recargo) => ({
        empresaId,
        tipo: recargo.tipo,
        milesimas: recargo.milesimas,
        vigenteDesde: recargo.vigenteDesde,
      }));
    });
  }
}
