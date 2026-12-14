import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  DatosSolicitudLicencia,
  OrigenSolicitudLicencia,
} from "@/application/licencias/SolicitarLicencia";
import type {
  LicenciaRevisionVista,
  PestaniaRevisionLicencias,
} from "@/application/licencias/ResolverLicencias";
import type {
  DatosTipoLicencia,
  TipoLicenciaVista,
} from "@/application/licencias/GestionarTiposLicencia";
import type { NovedadInicioLicenciaVista } from "@/application/licencias/ConsultarNovedadesLicencias";
import { DomainError } from "@/domain/shared/DomainError";
import type { LicenciaId, TipoLicenciaId } from "@/domain/shared/Ids";

/** TK-73 · RN-LIC-01 a 06: persistencia de licencias vía funciones private.*. */
export class DrizzleLicencias {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async solicitar(
    actor: ContextoUsuario,
    origen: OrigenSolicitudLicencia,
    datos: DatosSolicitudLicencia & { dias: number },
  ): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.solicitar_licencia(${datos.empleadoId}::bigint, ${datos.tipoLicenciaId}::bigint,
        ${datos.desde}::date, ${datos.hasta}::date, ${datos.motivo},
        ${datos.certificadoPresentado}, ${origen}) as error
    `);
  }

  async aprobar(actor: ContextoUsuario, licencia: LicenciaId): Promise<void> {
    await this.ejecutar(actor, sql`select private.aprobar_licencia(${licencia}::bigint) as error`);
  }

  async rechazar(actor: ContextoUsuario, licencia: LicenciaId, motivo: string): Promise<void> {
    await this.ejecutar(actor, sql`select private.rechazar_licencia(${licencia}::bigint, ${motivo}) as error`);
  }

  async cancelar(actor: ContextoUsuario, licencia: LicenciaId): Promise<void> {
    await this.ejecutar(actor, sql`select private.cancelar_licencia(${licencia}::bigint, ${null}) as error`);
  }

  async consultarRevision(
    actor: ContextoUsuario,
    pestania: PestaniaRevisionLicencias,
  ): Promise<readonly LicenciaRevisionVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: LicenciaRevisionVista[] | null }>(sql`
        select private.licencias_en_revision(${pestania}) as datos
      `);
      return (fila?.datos ?? []).map(mapearVistaLicencia);
    });
  }

  async consultarPropias(actor: ContextoUsuario): Promise<readonly LicenciaRevisionVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: LicenciaRevisionVista[] | null }>(sql`
        select private.licencias_propias() as datos
      `);
      return (fila?.datos ?? []).map(mapearVistaLicencia);
    });
  }

  async consultarNovedadesInicio(
    actor: ContextoUsuario,
    desde: string,
    hasta: string,
  ): Promise<readonly NovedadInicioLicenciaVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ novedades: NovedadInicioLicenciaVista[] | null }>(sql`
        select private.novedades_inicio_licencias(${desde}::date, ${hasta}::date) as novedades
      `);
      return fila?.novedades ?? [];
    });
  }

  async guardarTipo(actor: ContextoUsuario, datos: DatosTipoLicencia): Promise<TipoLicenciaId> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ id: number | null; error: string | null }>(sql`
        select * from private.guardar_tipo_licencia(${datos.codigo}, ${datos.nombre}, ${datos.unidad},
          ${datos.dias}::smallint, ${datos.remunerada}, ${datos.exigeCertificado}, ${datos.categoria})
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de guardar el tipo de licencia.");
      if (fila.error) throw new DomainError(fila.error);
      return fila.id as TipoLicenciaId;
    });
  }

  async desactivarTipo(actor: ContextoUsuario, tipo: TipoLicenciaId): Promise<void> {
    await this.ejecutar(actor, sql`select private.desactivar_tipo_licencia(${tipo}::bigint) as error`);
  }

  async listarTipos(actor: ContextoUsuario): Promise<readonly TipoLicenciaVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: TipoLicenciaVista[] | null }>(sql`
        select private.listar_tipos_licencia() as datos
      `);
      return (fila?.datos ?? []).map((t) => ({
        id: Number(t.id) as TipoLicenciaId,
        codigo: String(t.codigo),
        nombre: String(t.nombre),
        unidad: String(t.unidad),
        dias: t.dias === null || t.dias === undefined ? null : Number(t.dias),
        remunerada: Boolean(t.remunerada),
        exigeCertificado: Boolean(t.exigeCertificado),
        categoria: String(t.categoria),
        activa: Boolean(t.activa),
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

function mapearVistaLicencia(s: LicenciaRevisionVista): LicenciaRevisionVista {
  return {
    id: Number(s.id),
    empleadoId: Number(s.empleadoId),
    legajo: String(s.legajo),
    apellido: String(s.apellido),
    nombres: String(s.nombres),
    unidad: s.unidad === null || s.unidad === undefined ? "" : String(s.unidad),
    tipoNombre: String(s.tipoNombre),
    desde: String(s.desde),
    hasta: String(s.hasta),
    dias: Number(s.dias),
    estado: String(s.estado),
    certificadoPresentado: Boolean(s.certificadoPresentado),
    motivo: s.motivo ? String(s.motivo) : null,
    motivoRechazo: s.motivoRechazo ? String(s.motivoRechazo) : null,
  };
}
