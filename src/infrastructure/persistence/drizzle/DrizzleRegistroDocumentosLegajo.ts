import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { MetadatosDocumentoLegajo } from "@/application/personal/AdjuntarDocumentoLegajo";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

export class DrizzleRegistroDocumentosLegajo {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async listar(actor: ContextoUsuario, empleado: EmpleadoId) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ documentos: {
        id: string; nombre: string; clasificacion: "PENDIENTE" | "SENSIBLE" | "NO_SENSIBLE";
        borradoPendiente?: boolean; bloqueadoConservacion?: boolean;
      }[] | null }>(sql`
        select private.listar_documentos_legajo(${empleado}::bigint) as documentos
      `);
      return fila?.documentos ?? null;
    });
  }

  async clasificar(actor: ContextoUsuario, empleado: EmpleadoId, documento: string, sensible: boolean) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ guardado: boolean }>(sql`
        select private.clasificar_documento_legajo(${empleado}::bigint, ${documento}::bigint, ${sensible}::boolean) as guardado
      `);
      return fila?.guardado === true;
    });
  }

  async buscarParaDescarga(actor: ContextoUsuario, empleado: EmpleadoId, documento: string) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ ruta: string; nombre: string }>(sql`
        select * from private.documento_legajo_para_descarga(${empleado}::bigint, ${documento}::bigint)
      `);
      return fila ?? null;
    });
  }

  verificarAcceso(actor: ContextoUsuario, empleado: EmpleadoId): Promise<void> {
    return this.ejecutar(actor, sql`private.validar_adjuntar_documento_legajo(${empleado}::bigint)`);
  }

  guardar(actor: ContextoUsuario, empleado: EmpleadoId, documento: MetadatosDocumentoLegajo): Promise<void> {
    return this.ejecutar(actor, sql`private.guardar_documento_legajo(
      ${empleado}::bigint, ${documento.ruta}, ${documento.nombre}, ${documento.mime}, ${documento.bytes}::integer)`);
  }

  private async ejecutar(actor: ContextoUsuario, operacion: ReturnType<typeof sql>): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`select ${operacion} as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la operación sobre el documento.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}
