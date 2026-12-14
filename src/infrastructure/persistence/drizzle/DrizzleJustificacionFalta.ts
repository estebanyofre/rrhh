import { sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { ResultadoJustificacionMcp } from "@/application/disciplina/JustificarFalta";
import { idDe } from "@/domain/shared/Ids";
import { propagarErrorPeriodoPagado } from "./errorPeriodoPagado";

export class DrizzleJustificacionFalta {
  constructor(
    private readonly db: Pick<PostgresJsDatabase, "transaction">,
    private readonly archivos: {
      subir(falta: IdDe<"Falta">, archivo: File): Promise<string>;
      borrar(ruta: string): Promise<void>;
    },
  ) {}

  async certificados(usuario: ContextoUsuario, falta: IdDe<"Falta">) {
    const fila = await this.consultar<{
      detalle: {
        estado: string;
        archivos: { id: string; nombre: string; borradoPendiente?: boolean; bloqueadoConservacion?: boolean }[];
      } | null;
    }>(
      usuario, sql`select private.certificados_de_falta(${falta}::bigint) as detalle`,
    );
    return fila?.detalle ?? null;
  }

  certificado(usuario: ContextoUsuario, falta: IdDe<"Falta">, adjunto: string, descargar = false) {
    return this.consultar<{ ruta: string; nombre: string }>(usuario, sql`
      select * from private.certificado_falta_para_enlace(${falta}::bigint, ${adjunto}::bigint, ${descargar}::boolean)
    `);
  }

  async consultarParaJustificar(usuario: ContextoUsuario, falta: IdDe<"Falta">) {
    return this.consultar<{ exigeCertificado: boolean; estado: string }>(usuario, sql`
      select * from private.falta_para_justificar(${falta}::bigint)
    `);
  }

  private async consultar<Fila extends Record<string, unknown>>(usuario: ContextoUsuario, consulta: SQL) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${usuario.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${usuario.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<Fila>(consulta);
      return fila ?? null;
    });
  }

  async guardar(usuario: ContextoUsuario, falta: IdDe<"Falta">, texto: string, certificado?: File): Promise<void> {
    const ruta = certificado ? await this.archivos.subir(falta, certificado) : null;
    try {
      await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.usuario_id', ${usuario.id}, true)`);
        const [fila] = await tx.execute<{ error: string | null }>(sql`
          select private.justificar_falta(${falta}::bigint, ${texto}, ${ruta},
            ${certificado?.name ?? null}, ${certificado?.type ?? null}, ${certificado?.size ?? null}::integer) as error
        `);
        if (!fila) throw new Error("No se obtuvo el resultado de la justificación.");
        if (fila.error) throw new DomainError(fila.error);
      });
    } catch (error) {
      // Un fallo de conexión puede dejar incierto si PostgreSQL confirmó la operación.
      const causa = error instanceof Error ? error.cause : null;
      const rechazoSql = causa && typeof causa === "object" && "severity_local" in causa;
      if (ruta && (error instanceof DomainError || rechazoSql)) {
        try {
          await this.archivos.borrar(ruta);
        } catch (errorLimpieza) {
          throw new AggregateError([error, errorLimpieza], "No se pudo revertir la subida del certificado.");
        }
      }
      propagarErrorPeriodoPagado(error);
    }
  }

  async justificarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: IdDe<"Falta">, texto: string,
  ): Promise<ResultadoJustificacionMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; estado: string | null;
      }>(sql`
        select * from private.justificar_falta_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${falta}::bigint, ${texto}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la justificación MCP.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || !fila.estado) {
        throw new Error("La justificación MCP no devolvió el estado guardado.");
      }
      return {
        faltaId: idDe<"Falta">(Number(fila.id)),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        estado: fila.estado,
        repetida: fila.repetida === true,
      };
    }).catch(propagarErrorPeriodoPagado);
  }
}
