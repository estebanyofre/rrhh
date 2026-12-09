import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DatosInvitacion, RegistroInvitacion } from "@/application/identidad/InvitarUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";

export class DrizzleRegistroInvitacion implements RegistroInvitacion {
  constructor(private readonly db: PostgresJsDatabase) {}

  async listarLegajosDisponibles(actor: UsuarioId) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor}, true)`);
      return [...await tx.execute<{ id: string; legajo: string; nombre: string }>(sql`
        select * from private.listar_legajos_para_invitar()
      `)];
    });
  }

  async registrar(actor: UsuarioId, id: UsuarioId, datos: DatosInvitacion): Promise<void> {
    const unidades = sql.join(datos.unidades.map((unidad) => sql`${unidad}::bigint`), sql`, `);
    const resultado = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor}, true)`);
      const argumentos = sql`${id}::uuid, ${datos.email}, ${datos.nombres}, ${datos.apellido},
        ${datos.perfil}, array[${unidades}]::bigint[]`;
      const operacion = datos.empleadoId === undefined
        ? sql`private.registrar_invitacion(${argumentos})`
        : sql`private.registrar_invitacion_empleado(${argumentos}, ${datos.empleadoId}::bigint)`;
      return tx.execute<{ error: string | null }>(sql`select ${operacion} as error`);
    });
    const error = resultado[0]?.error;
    if (error) throw new DomainError(error);
  }
}
