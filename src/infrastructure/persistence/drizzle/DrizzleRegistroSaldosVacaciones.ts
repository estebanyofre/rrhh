import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SaldoVacacionesVista } from "@/application/vacaciones/ConsultarSaldosVacaciones";
import { DomainError } from "@/domain/shared/DomainError";

interface FilaSaldo extends Record<string, unknown> {
  empleado_id: string | number;
  legajo: string;
  apellido: string;
  nombres: string;
  anio_periodo: number;
  dias_corresponden: number;
  anios_antiguedad: number;
  dias_trabajados: number;
  dias_usados: number;
  dias_pendientes: number;
  calculado_en: Date | string;
}

/** UC-23: cálculo y consulta de saldos mediante las funciones protegidas. */
export class DrizzleRegistroSaldosVacaciones {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async calcular(actor: ContextoUsuario, periodo: number): Promise<void> {
    exigirPermiso(actor, "vacaciones:administrar");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.calcular_saldos_vacaciones(${periodo}::integer) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado del cálculo de saldos.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario, periodo: number): Promise<readonly SaldoVacacionesVista[]> {
    exigirPermiso(actor, "vacaciones:administrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const filas = await tx.execute<FilaSaldo>(sql`
        select * from private.consultar_saldos_vacaciones(${periodo}::integer)
      `);
      return [...filas].map((fila) => ({
        empleadoId: Number(fila.empleado_id),
        legajo: fila.legajo,
        apellido: fila.apellido,
        nombres: fila.nombres,
        anioPeriodo: Number(fila.anio_periodo),
        diasCorresponden: Number(fila.dias_corresponden),
        aniosAntiguedad: Number(fila.anios_antiguedad),
        diasTrabajados: Number(fila.dias_trabajados),
        diasUsados: Number(fila.dias_usados),
        diasPendientes: Number(fila.dias_pendientes),
        calculadoEn: new Date(fila.calculado_en).toISOString(),
      }));
    });
  }
}
