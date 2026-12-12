import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type {
  DatosEmpresaPlataforma,
  DatosPrimerAdmin,
  EmpresaPlataformaResumen,
  RegistroPlataforma,
} from "@/application/plataforma/Plataforma";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { empresaId as aEmpresaId, uuidDe, type EmpresaId, type UsuarioId } from "@/domain/shared/Ids";

/** TK-39: funciones private.* de plataforma; solo el super admin las pasa. */
export class DrizzlePlataforma implements RegistroPlataforma {
  constructor(private readonly db: PostgresJsDatabase) {}

  async listar(actor: ContextoUsuario): Promise<readonly EmpresaPlataformaResumen[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const filas = await tx.execute<{
        id: string | number;
        nombre: string;
        activa: boolean;
        usuarios_activos: string | number;
        empleados: string | number;
        ultimo_acceso: string | Date | null;
        primer_admin: string;
        primer_admin_usuario: string | null;
        primer_admin_email: string | null;
      }>(sql`select * from private.listar_empresas_plataforma()`);
      return filas.map((fila) => ({
        id: aEmpresaId(Number(fila.id)),
        nombre: fila.nombre,
        activa: fila.activa,
        usuariosActivos: Number(fila.usuarios_activos),
        empleados: Number(fila.empleados),
        ultimoAcceso: fila.ultimo_acceso ? new Date(fila.ultimo_acceso).toISOString() : null,
        primerAdmin: fila.primer_admin,
        primerAdminUsuario: fila.primer_admin_usuario ? uuidDe<"Usuario">(fila.primer_admin_usuario) : null,
        primerAdminEmail: fila.primer_admin_email,
      }));
    });
  }

  async crearEmpresa(actor: ContextoUsuario, datos: DatosEmpresaPlataforma): Promise<EmpresaId> {
    const [fila] = await this.ejecutar<{ id: string | null; error: string | null }>(actor, sql`
      select id::text as id, error from private.registrar_empresa_de_plataforma(
        ${datos.nombre}::text, ${datos.razonSocial ?? null}::text,
        ${datos.cuit ?? null}::text, ${datos.nombreFantasia ?? null}::text
      )
    `);
    if (fila?.error) throw new DomainError(fila.error);
    if (!fila?.id) throw new Error("No se obtuvo la empresa creada");
    return aEmpresaId(Number(fila.id));
  }

  async invitarPrimerAdminExistente(
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    email: string,
  ): Promise<boolean> {
    const [fila] = await this.ejecutar<{ error: string | null }>(
      actor,
      sql`select private.invitar_primer_admin_existente(${empresaId}::bigint, ${email}) as error`,
    );
    if (fila?.error === "USR-USUARIO-INEXISTENTE") return false;
    if (fila?.error) throw new DomainError(fila.error);
    return true;
  }

  async registrarPrimerAdmin(
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    id: UsuarioId,
    datos: DatosPrimerAdmin,
  ): Promise<void> {
    const [fila] = await this.ejecutar<{ error: string | null }>(actor, sql`
      select private.registrar_primer_admin(${empresaId}::bigint, ${id}::uuid,
        ${datos.email}, ${datos.nombres}, ${datos.apellido}) as error
    `);
    if (fila?.error) throw new DomainError(fila.error);
  }

  async cambiarActiva(actor: ContextoUsuario, empresaId: EmpresaId, activa: boolean): Promise<void> {
    const [fila] = await this.ejecutar<{ error: string | null }>(
      actor,
      sql`select private.cambiar_activa_empresa(${empresaId}::bigint, ${activa}::boolean) as error`,
    );
    if (fila?.error) throw new DomainError(fila.error);
  }

  async cancelarInvitacionPendiente(
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    objetivo: UsuarioId,
  ): Promise<void> {
    const [fila] = await this.ejecutar<{ error: string | null }>(actor, sql`
      select private.cancelar_membresia_pendiente(${empresaId}::bigint, ${objetivo}::uuid) as error
    `);
    if (fila?.error) throw new DomainError(fila.error);
  }

  private async ejecutar<Fila extends Record<string, unknown>>(actor: ContextoUsuario, consulta: ReturnType<typeof sql>) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      return tx.execute<Fila>(consulta);
    });
  }
}
