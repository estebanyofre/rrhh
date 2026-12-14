import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  BloqueoConservacionDocumento, RegistroConservacionDocumentos,
  RegistroSolicitudesTitularesDocumentos, SolicitudTitularDocumento,
  TipoDocumentoConservacion, TipoSolicitudTitularDocumento,
} from "@/application/shared/GestionarConservacionDocumentos";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";

/** TK-88: bloqueos de conservación y solicitudes de titulares (tablas privadas). */
export class DrizzleConservacionDocumentos implements
  RegistroConservacionDocumentos, RegistroSolicitudesTitularesDocumentos {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async registrarBloqueo(
    actor: ContextoUsuario, tipo: TipoDocumentoConservacion, documentoId: number, motivo: string,
  ): Promise<number> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ error: string | null; id: number | string | null }>(sql`
        select * from private.registrar_bloqueo_conservacion_documento(
          ${tipo}, ${documentoId}::bigint, ${motivo})`);
      if (!fila) throw new Error("No se obtuvo el resultado del bloqueo de conservación.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null) throw new Error("El bloqueo de conservación no devolvió su identificador.");
      return Number(fila.id);
    });
  }

  async levantarBloqueo(actor: ContextoUsuario, bloqueoId: number, motivo: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.levantar_bloqueo_conservacion_documento(${bloqueoId}::bigint, ${motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de levantar el bloqueo.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async listarBloqueos(actor: ContextoUsuario): Promise<BloqueoConservacionDocumento[]> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const filas = await tx.execute<{
        id: number | string; tipo_documento: string; documento_id: number | string;
        empleado_id: number | string; documento_nombre: string; motivo: string;
        creado_en: Date; levantado_en: Date | null; motivo_levantamiento: string | null;
      }>(sql`select * from private.listar_bloqueos_conservacion_documentos()`);
      return [...filas].map((fila) => ({
        id: Number(fila.id),
        tipo: fila.tipo_documento === "CERTIFICADO" ? "CERTIFICADO" : "LEGAJO",
        documentoId: Number(fila.documento_id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        documentoNombre: fila.documento_nombre,
        motivo: fila.motivo,
        creadoEn: fila.creado_en,
        levantadoEn: fila.levantado_en,
        motivoLevantamiento: fila.motivo_levantamiento,
      }));
    });
  }

  async crearSolicitud(
    actor: ContextoUsuario, tipo: TipoSolicitudTitularDocumento,
    documentoTipo: TipoDocumentoConservacion | null, documentoId: number | null,
  ): Promise<number> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ error: string | null; id: number | string | null }>(sql`
        select * from private.crear_solicitud_titular_documento(
          ${tipo}, ${documentoTipo}, ${documentoId}::bigint)`);
      if (!fila) throw new Error("No se obtuvo el resultado de la solicitud del titular.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null) throw new Error("La solicitud del titular no devolvió su identificador.");
      return Number(fila.id);
    });
  }

  async listarSolicitudes(actor: ContextoUsuario): Promise<SolicitudTitularDocumento[]> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const filas = await tx.execute<{
        id: number | string; empleado_id: number | string; solicitante: string; tipo: string;
        documento_tipo: string | null; documento_id: number | string | null; estado: string;
        creada_en: Date; atendida_en: Date | null;
      }>(sql`select * from private.listar_solicitudes_titulares_mcp()`);
      return [...filas].map((fila) => ({
        id: Number(fila.id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        solicitante: fila.solicitante,
        tipo: fila.tipo === "RECTIFICACION" ? "RECTIFICACION" : fila.tipo === "SUPRESION" ? "SUPRESION" : "ACCESO",
        documentoTipo: fila.documento_tipo === "CERTIFICADO" ? "CERTIFICADO" : fila.documento_tipo === "LEGAJO" ? "LEGAJO" : null,
        documentoId: fila.documento_id === null ? null : Number(fila.documento_id),
        estado: fila.estado === "ATENDIDA" ? "ATENDIDA" : "PENDIENTE",
        creadaEn: fila.creada_en,
        atendidaEn: fila.atendida_en,
      }));
    });
  }

  async atenderSolicitud(actor: ContextoUsuario, solicitudId: number): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.atender_solicitud_titular_documento(${solicitudId}::bigint) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de atender la solicitud.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  private async fijarContexto(
    tx: Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0],
    actor: ContextoUsuario,
  ): Promise<void> {
    await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
    await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
  }
}
