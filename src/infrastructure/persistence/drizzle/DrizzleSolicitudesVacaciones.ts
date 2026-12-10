import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import type { DatosSolicitudVacaciones } from "@/application/vacaciones/SolicitarVacaciones";
import type { VacacionesEmpleadoVista } from "@/application/vacaciones/ConsultarVacacionesEmpleado";
import type {
  DestinatarioSolicitudVacaciones, PestaniaRevision, SolicitudRevisionVista, SolicitudVacacionesId,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import type { CalendarioVacacionesVista } from "@/application/vacaciones/ConsultarCalendarioVacaciones";
import type { IdDe as IdDeTipo } from "@/domain/shared/Ids";

interface DatosVacaciones {
  empleado: { id: number; legajo: string; apellido: string; nombres: string };
  saldos: VacacionesEmpleadoVista["saldos"][number][];
  solicitudes: VacacionesEmpleadoVista["solicitudes"][number][];
}

/** UC-24: alta de solicitudes y consulta de saldos/solicitudes de un empleado. */
export class DrizzleSolicitudesVacaciones {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async solicitar(actor: ContextoUsuario, datos: DatosSolicitudVacaciones & { dias: number }): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.solicitar_vacaciones(${datos.empleadoId}::bigint, ${datos.anioPeriodo}::integer,
          ${datos.desde}::date, ${datos.hasta}::date, ${datos.comentario}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la solicitud de vacaciones.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async aprobar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId): Promise<DestinatarioSolicitudVacaciones | null> {
    return this.resolverConDestinatario(actor, solicitud,
      sql`select private.aprobar_solicitud_vacaciones(${solicitud}::bigint) as error`);
  }

  async rechazar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, motivo: string): Promise<DestinatarioSolicitudVacaciones | null> {
    return this.resolverConDestinatario(actor, solicitud,
      sql`select private.rechazar_solicitud_vacaciones(${solicitud}::bigint, ${motivo}) as error`);
  }

  private async resolverConDestinatario(
    actor: ContextoUsuario, solicitud: SolicitudVacacionesId, consulta: ReturnType<typeof sql>,
  ): Promise<DestinatarioSolicitudVacaciones | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado de la resolución.");
      if (fila.error) throw new DomainError(fila.error);
      const [destino] = await tx.execute<{ datos: DestinatarioSolicitudVacaciones | null }>(sql`
        select private.destinatario_solicitud_vacaciones(${solicitud}::bigint) as datos
      `);
      return destino?.datos ?? null;
    });
  }

  async cancelar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, comentario: string | null): Promise<void> {
    await this.ejecutar(actor, sql`select private.cancelar_solicitud_vacaciones(${solicitud}::bigint, ${comentario}) as error`);
  }

  private async ejecutar(actor: ContextoUsuario, consulta: ReturnType<typeof sql>) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado de la operación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultarRevision(actor: ContextoUsuario, pestania: PestaniaRevision): Promise<readonly SolicitudRevisionVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ datos: SolicitudRevisionVista[] | null }>(sql`
        select private.solicitudes_en_revision(${pestania}) as datos
      `);
      return (fila?.datos ?? []).map((s) => ({
        id: Number(s.id), empleadoId: Number(s.empleadoId), legajo: String(s.legajo),
        apellido: String(s.apellido), nombres: String(s.nombres), unidad: String(s.unidad ?? ""),
        anioPeriodo: Number(s.anioPeriodo), desde: String(s.desde), hasta: String(s.hasta),
        dias: Number(s.dias), estado: String(s.estado),
        comentario: s.comentario ? String(s.comentario) : null,
        motivoRechazo: s.motivoRechazo ? String(s.motivoRechazo) : null,
      }));
    });
  }

  async consultarCalendario(
    actor: ContextoUsuario, desde: string, hasta: string, unidadId: IdDeTipo<"UnidadNegocio"> | null,
  ): Promise<CalendarioVacacionesVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ datos: CalendarioVacacionesVista | null }>(sql`
        select private.calendario_vacaciones(${desde}::date, ${hasta}::date, ${unidadId}::bigint) as datos
      `);
      const datos = fila?.datos;
      if (!datos) return null;
      return {
        solicitudes: (datos.solicitudes ?? []).map((s) => ({
          id: Number(s.id), empleadoId: Number(s.empleadoId), legajo: String(s.legajo),
          apellido: String(s.apellido), nombres: String(s.nombres),
          desde: String(s.desde), hasta: String(s.hasta), dias: Number(s.dias),
          estado: String(s.estado), anioPeriodo: Number(s.anioPeriodo),
        })),
        ausenciasPorDia: (datos.ausenciasPorDia ?? []).map((d) => ({
          fecha: String(d.fecha), cantidad: Number(d.cantidad),
        })),
      };
    });
  }

  async consultar(actor: ContextoUsuario, objetivo: EmpleadoId | null): Promise<VacacionesEmpleadoVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ datos: DatosVacaciones | null }>(sql`
        select private.vacaciones_para_solicitar(${objetivo}::bigint) as datos
      `);
      const datos = fila?.datos;
      if (!datos) return null;
      return {
        empleado: {
          id: idDe<"Empleado">(Number(datos.empleado.id)),
          legajo: datos.empleado.legajo,
          apellido: datos.empleado.apellido,
          nombres: datos.empleado.nombres,
        },
        saldos: datos.saldos.map((s) => ({
          anioPeriodo: Number(s.anioPeriodo), diasCorresponden: Number(s.diasCorresponden),
          diasUsados: Number(s.diasUsados), diasPendientes: Number(s.diasPendientes),
          disponible: Boolean(s.disponible),
        })),
        solicitudes: datos.solicitudes.map((s) => ({
          id: Number(s.id), anioPeriodo: Number(s.anioPeriodo),
          desde: String(s.desde), hasta: String(s.hasta), dias: Number(s.dias),
          estado: String(s.estado), comentario: s.comentario ? String(s.comentario) : null,
        })),
      };
    });
  }
}
