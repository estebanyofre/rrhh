import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import type { DatosSolicitudVacaciones } from "@/application/vacaciones/SolicitarVacaciones";
import type { VacacionesEmpleadoVista } from "@/application/vacaciones/ConsultarVacacionesEmpleado";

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
