import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DatosInvitacion, RegistroInvitacion } from "@/application/identidad/InvitarUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { uuidDe } from "@/domain/shared/Ids";

export class DrizzleRegistroInvitacion implements RegistroInvitacion {
  constructor(private readonly db: PostgresJsDatabase) {}

  async listarLegajosDisponibles(actor: ContextoUsuario) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      return [...await tx.execute<{ id: string; legajo: string; nombre: string }>(sql`
        select * from private.listar_legajos_para_invitar()
      `)];
    });
  }

  async invitarExistente(actor: ContextoUsuario, datos: DatosInvitacion): Promise<UsuarioId | null> {
    const unidades = sql.join(datos.unidades.map((unidad) => sql`${unidad}::bigint`), sql`, `);
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const legajo = datos.empleadoId === undefined ? sql`null::bigint` : sql`${datos.empleadoId}::bigint`;
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_invitacion_existente(${datos.email}, ${datos.perfil},
          array[${unidades}]::bigint[], ${legajo}) as error
      `);
      const error = fila?.error;
      if (error === "USR-USUARIO-INEXISTENTE") return null;
      if (error) throw new DomainError(error);
      const [usuario] = await tx.execute<{ id: string }>(sql`
        select id::text as id from public.usuarios where lower(email) = lower(${datos.email}) limit 1
      `);
      return usuario ? uuidDe<"Usuario">(usuario.id) : null;
    });
  }

  async registrar(actor: ContextoUsuario, id: UsuarioId, datos: DatosInvitacion): Promise<void> {
    const unidades = sql.join(datos.unidades.map((unidad) => sql`${unidad}::bigint`), sql`, `);
    const resultado = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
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
