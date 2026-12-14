import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  DatosHorarioNuevo, RegistroHorarioLegajoMcp, ResultadoHorarioMcp,
} from "@/application/personal/ConfigurarHorario";
import type {
  RegistroExcepcionesHorario, RegistroExcepcionesHorarioMcp,
  ResultadoExcepcionHorarioMcp, ResultadoQuitarExcepcionHorarioMcp,
} from "@/application/personal/GestionarExcepcionHorario";
import { idDe } from "@/domain/shared/Ids";
import type { ExcepcionHorario } from "@/domain/personal/Horario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * Persistencia del horario del legajo (UC-41). Las escrituras pasan por
 * funciones `private` transaccionales que repiten permiso y alcance como
 * segunda barrera; el cierre de la vigencia anterior y el alta de la nueva
 * son una sola unidad (RN-HOR-01).
 */
export class DrizzleRegistroHorarios implements
  RegistroExcepcionesHorario, RegistroExcepcionesHorarioMcp, RegistroHorarioLegajoMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosHorarioNuevo): Promise<void> {
    const payload = {
      vigenteDesde: datos.vigenteDesde,
      semanasCiclo: datos.semanasCiclo,
      motivo: datos.motivo ?? null,
      reglasSemanales: datos.reglasSemanales,
      reglasMensuales: datos.reglasMensuales,
      excepciones: datos.excepciones,
    };
    await this.ejecutar(actor,
      sql`select private.guardar_horario_empleado(${empleadoId}::bigint, ${JSON.stringify(payload)}::text::jsonb) as error`);
  }

  async agregar(actor: ContextoUsuario, empleadoId: EmpleadoId, excepcion: ExcepcionHorario): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.excepcion_horario(${empleadoId}::bigint, ${excepcion.fecha}::date,
        ${excepcion.sinJornada}, ${JSON.stringify(excepcion.tramos)}::text::jsonb) as error`);
  }

  async quitar(actor: ContextoUsuario, empleadoId: EmpleadoId, fecha: string): Promise<void> {
    await this.ejecutar(actor,
      sql`select private.quitar_excepcion_horario(${empleadoId}::bigint, ${fecha}::date) as error`);
  }

  async guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, datos: DatosHorarioNuevo,
  ): Promise<ResultadoHorarioMcp> {
    const payload = {
      vigenteDesde: datos.vigenteDesde,
      semanasCiclo: datos.semanasCiclo,
      motivo: datos.motivo ?? null,
      reglasSemanales: datos.reglasSemanales,
      reglasMensuales: datos.reglasMensuales,
      excepciones: datos.excepciones,
    };
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; repetida: boolean; horario_id: number | string | null;
        empleado_id: number | string | null; vigente_desde: string | Date | null;
        semanas_ciclo: number | null;
      }>(sql`
        select * from private.guardar_horario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${empleadoId}::bigint, ${JSON.stringify(payload)}::text::jsonb
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del horario MCP.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.horario_id === null || fila.empleado_id === null || !fila.vigente_desde || fila.semanas_ciclo === null) {
        throw new Error("El horario MCP no devolvió la vigencia guardada.");
      }
      return {
        horarioId: Number(fila.horario_id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        vigenteDesde: fechaISO(fila.vigente_desde),
        semanasCiclo: Number(fila.semanas_ciclo),
        repetida: fila.repetida === true,
      };
    });
  }

  async agregarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, excepcion: ExcepcionHorario,
  ): Promise<ResultadoExcepcionHorarioMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; repetida: boolean; excepcion_id: number | string | null;
        horario_id: number | string | null; empleado_id: number | string | null;
        fecha: string | Date | null;
      }>(sql`
        select * from private.agregar_excepcion_horario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${empleadoId}::bigint, ${excepcion.fecha}::date,
          ${excepcion.sinJornada}, ${JSON.stringify(excepcion.tramos)}::text::jsonb
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la excepción MCP.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.excepcion_id === null || fila.horario_id === null || fila.empleado_id === null || !fila.fecha) {
        throw new Error("La excepción MCP no devolvió la excepción guardada.");
      }
      return {
        excepcionId: Number(fila.excepcion_id),
        horarioId: Number(fila.horario_id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        fecha: fechaISO(fila.fecha),
        repetida: fila.repetida === true,
      };
    });
  }

  async quitarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, fecha: string,
  ): Promise<ResultadoQuitarExcepcionHorarioMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; repetida: boolean; excepcion_id: number | string | null;
        empleado_id: number | string | null; fecha: string | Date | null; eliminada: boolean;
      }>(sql`
        select * from private.quitar_excepcion_horario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${empleadoId}::bigint, ${fecha}::date
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de quitar la excepción MCP.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.excepcion_id === null || fila.empleado_id === null || !fila.fecha || fila.eliminada !== true) {
        throw new Error("La excepción MCP no devolvió la excepción eliminada.");
      }
      return {
        excepcionId: Number(fila.excepcion_id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        fecha: fechaISO(fila.fecha),
        eliminada: true,
        repetida: fila.repetida === true,
      };
    });
  }

  private async ejecutar(actor: ContextoUsuario, consulta: ReturnType<typeof sql>): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado del horario.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}

function fechaISO(valor: string | Date): string {
  return valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor);
}
