import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  DatosEntregaManual,
  LineaEmitibleVista,
  ReciboEmitidoVista,
} from "@/application/liquidacion/EmitirRecibo";
import { DomainError } from "@/domain/shared/DomainError";

/** TK-74 · UC-90/91: emisión versionada y entregas vía funciones private.*. */
export class DrizzleRecibos {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async emitir(actor: ContextoUsuario, lineaId: number): Promise<ReciboEmitidoVista> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ id: number | null; version: number | null; huella: string | null; repetida: boolean | null; error: string | null }>(sql`
        select * from private.emitir_recibo(${lineaId}::bigint)
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la emisión del recibo.");
      if (fila.error) throw new DomainError(fila.error);
      return {
        id: Number(fila.id),
        lineaId,
        version: Number(fila.version),
        huella: String(fila.huella),
        repetida: fila.repetida === true,
      };
    });
  }

  async listar(
    actor: ContextoUsuario,
    anio: number | null,
    mes: number | null,
  ): Promise<readonly LineaEmitibleVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: LineaEmitibleVista[] | null }>(sql`
        select private.listar_lineas_emitibles(${anio}::integer, ${mes}::integer) as datos
      `);
      return (fila?.datos ?? []).map((l) => ({
        lineaId: Number(l.lineaId),
        legajo: String(l.legajo),
        empleado: String(l.empleado),
        anio: Number(l.anio),
        mes: Number(l.mes),
        pagadaEn: String(l.pagadaEn),
        neto: l.neto === null || l.neto === undefined ? null : Number(l.neto),
        reciboId: l.reciboId === null || l.reciboId === undefined ? null : Number(l.reciboId),
        version: l.version === null || l.version === undefined ? null : Number(l.version),
        huella: l.huella ? String(l.huella) : null,
        entregas: Number(l.entregas ?? 0),
      }));
    });
  }

  async registrar(actor: ContextoUsuario, reciboId: number, datos: DatosEntregaManual): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.registrar_entrega_manual(${reciboId}::bigint, ${datos.medio}, ${datos.firmaModalidad}, ${datos.incidencia}) as error
    `);
  }

  async registrarWeb(actor: ContextoUsuario, lineaId: number): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ registrada: boolean | null }>(sql`
        select private.registrar_entrega_web(${lineaId}::bigint) as registrada
      `);
      return fila?.registrada === true;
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
