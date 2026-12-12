import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { DatosHorarioNuevo } from "@/application/personal/ConfigurarHorario";
import type { RegistroExcepcionesHorario } from "@/application/personal/GestionarExcepcionHorario";
import type { ExcepcionHorario } from "@/domain/personal/Horario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * Persistencia del horario del legajo (UC-41). Las escrituras pasan por
 * funciones `private` transaccionales que repiten permiso y alcance como
 * segunda barrera; el cierre de la vigencia anterior y el alta de la nueva
 * son una sola unidad (RN-HOR-01).
 */
export class DrizzleRegistroHorarios implements RegistroExcepcionesHorario {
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
