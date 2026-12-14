import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  DatosPagoServicio,
  DatosValidacionServicio,
  PagoServicioVista,
} from "@/application/liquidacion/GestionarServiciosIndependientes";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/** TK-75 · RN-MIX-01/03: validaciones y pagos del circuito separado. */
export class DrizzleServiciosIndependientes {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(
    actor: ContextoUsuario,
    empleadoId: EmpleadoId,
    datos: DatosValidacionServicio,
  ): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.guardar_validacion_servicio(${empleadoId}::bigint, ${datos.vigenteDesde}::date,
        ${datos.fuente}, ${datos.validadoPor}, ${datos.motivo}) as error
    `);
  }

  async registrar(actor: ContextoUsuario, datos: DatosPagoServicio): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.registrar_pago_servicio(${datos.empleadoId}::bigint, ${datos.fecha}::date,
        ${datos.importeCentavos}::bigint, ${datos.comprobanteTipo}, ${datos.comprobanteNumero}, ${datos.concepto}) as error
    `);
  }

  async listar(
    actor: ContextoUsuario,
    desde: string | null,
    hasta: string | null,
  ): Promise<readonly PagoServicioVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: PagoServicioVista[] | null }>(sql`
        select private.listar_pagos_servicio(${desde}::date, ${hasta}::date) as datos
      `);
      return (fila?.datos ?? []).map((p) => ({
        id: Number(p.id),
        empleadoId: Number(p.empleadoId),
        legajo: String(p.legajo),
        empleado: String(p.empleado),
        fecha: String(p.fecha),
        importeCentavos: Number(p.importeCentavos),
        comprobanteTipo: String(p.comprobanteTipo),
        comprobanteNumero: String(p.comprobanteNumero),
        concepto: String(p.concepto),
      }));
    });
  }

  private async ejecutar(actor: ContextoUsuario, consulta: ReturnType<typeof sql>) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado de la operación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}
