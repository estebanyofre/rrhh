import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  DatosConciliacionPeriodo,
  PeriodoLiquidacionId,
  ResumenConciliacionVista,
} from "@/application/liquidacion/ConciliacionEstudio";
import type { ResultadoImportado } from "@/domain/liquidacion/Conciliacion";
import { DomainError } from "@/domain/shared/DomainError";

/** TK-76 · RN-CON-01 a 04: exportación, importación y resumen vía funciones private.*. */
export class DrizzleConciliacion {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async obtenerDatos(
    actor: ContextoUsuario,
    periodoId: PeriodoLiquidacionId,
  ): Promise<DatosConciliacionPeriodo | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: DatosConciliacionPeriodo | null }>(sql`
        select private.datos_conciliacion(${periodoId}::bigint) as datos
      `);
      return fila?.datos ?? null;
    });
  }

  async guardarExportacion(
    actor: ContextoUsuario,
    periodoId: PeriodoLiquidacionId,
    contenido: string,
    resumen: { lineas: number },
  ): Promise<{ version: number; huella: string; repetida: boolean }> {
    const huella = createHash("sha256").update(contenido, "utf8").digest("hex");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ version: number | null; repetida: boolean | null; error: string | null }>(sql`
        select * from private.registrar_exportacion_estudio(${periodoId}::bigint, ${huella}, ${JSON.stringify(resumen)}::jsonb)
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la exportación.");
      if (fila.error) throw new DomainError(fila.error);
      return { version: Number(fila.version), huella, repetida: fila.repetida === true };
    });
  }

  async registrar(
    actor: ContextoUsuario,
    periodoId: PeriodoLiquidacionId,
    texto: string,
    resultados: readonly ResultadoImportado[],
  ): Promise<{ importacionId: number; repetida: boolean; filas: number }> {
    const huellaArchivo = createHash("sha256").update(texto, "utf8").digest("hex");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ id: number | null; repetida: boolean | null; filas: number | null; error: string | null }>(sql`
        select * from private.registrar_importacion_estudio(${periodoId}::bigint, ${huellaArchivo}, ${JSON.stringify(resultados)}::jsonb)
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la importación.");
      if (fila.error) throw new DomainError(fila.error);
      return { importacionId: Number(fila.id), repetida: fila.repetida === true, filas: Number(fila.filas) };
    });
  }

  async resumen(
    actor: ContextoUsuario,
    periodoId: PeriodoLiquidacionId,
  ): Promise<ResumenConciliacionVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: ResumenConciliacionVista | null }>(sql`
        select private.resumen_conciliacion(${periodoId}::bigint) as datos
      `);
      return fila?.datos ?? null;
    });
  }

  async registrarRectificativa(
    actor: ContextoUsuario,
    resultadoId: number,
    importeCentavos: number,
    motivo: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_rectificativa(${resultadoId}::bigint, ${importeCentavos}::bigint, ${motivo}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la rectificativa.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}
