import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type {
  RegistroUsuariosPlataforma,
  UsuarioPlataformaResumen,
} from "@/application/plataforma/UsuariosPlataforma";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { esCodigoDePerfil } from "@/domain/identidad/Perfil";
import { DomainError } from "@/domain/shared/DomainError";
import { empresaId as aEmpresaId, idDe, uuidDe, type EmpresaId, type UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/**
 * TK-43 (ADR 0016): funciones private.* de usuarios de plataforma. Solo el
 * super admin las pasa; la base vuelve a exigirlo en cada una.
 */
export class DrizzleUsuariosPlataforma implements RegistroUsuariosPlataforma {
  constructor(private readonly db: PostgresJsDatabase) {}

  async listar(actor: ContextoUsuario, empresa: EmpresaId | null): Promise<readonly UsuarioPlataformaResumen[]> {
    const filas = await this.ejecutar<{
      id: string;
      nombre: string;
      nombres: string;
      apellido: string;
      email: string;
      empresa_id: string | number;
      empresa_nombre: string;
      perfil: string;
      unidades: string[] | null;
      unidades_ids: (string | number)[] | null;
      activo: boolean;
      estado: string;
      ultimo_acceso_en: string | null;
      doble_factor_activo: boolean;
    }>(actor, sql`select * from private.listar_usuarios_plataforma(${empresa}::bigint)`);
    return filas.map((fila) => {
      if (!esCodigoDePerfil(fila.perfil)) throw new Error("Perfil de usuario desconocido");
      return {
        id: uuidDe<"Usuario">(fila.id),
        nombre: fila.nombre,
        nombres: fila.nombres,
        apellido: fila.apellido,
        email: fila.email,
        empresaId: aEmpresaId(Number(fila.empresa_id)),
        empresaNombre: fila.empresa_nombre,
        perfil: fila.perfil,
        unidades: fila.unidades ?? [],
        unidadesIds: (fila.unidades_ids ?? []).map((unidad) => idDe<"UnidadNegocio">(Number(unidad))),
        activo: fila.activo,
        estado: fila.estado,
        ultimoAcceso: fila.ultimo_acceso_en,
        dobleFactorActivo: fila.doble_factor_activo === true,
      };
    });
  }

  async listarUnidades(actor: ContextoUsuario, empresa: EmpresaId): Promise<readonly UnidadNegocioResumen[]> {
    const filas = await this.ejecutar<{ id: string | number; codigo: string; nombre: string; activa: boolean }>(
      actor,
      sql`select * from private.listar_unidades_empresa(${empresa}::bigint)`,
    );
    return filas.map((fila) => ({
      id: Number(fila.id),
      codigo: fila.codigo,
      nombre: fila.nombre,
      activa: fila.activa,
    }));
  }

  async cambiarEstado(actor: ContextoUsuario, empresa: EmpresaId, objetivo: UsuarioId, activo: boolean): Promise<void> {
    await this.errorSiHay(actor, sql`
      select private.cambiar_estado_membresia(${empresa}::bigint, ${objetivo}::uuid, ${activo}::boolean) as error
    `);
  }

  async modificarPerfilYAlcance(
    actor: ContextoUsuario,
    empresa: EmpresaId,
    objetivo: UsuarioId,
    perfil: UsuarioPlataformaResumen["perfil"],
    unidades: Parameters<RegistroUsuariosPlataforma["modificarPerfilYAlcance"]>[4],
  ): Promise<void> {
    const ids = sql.join(unidades.map((unidad) => sql`${unidad}::bigint`), sql`, `);
    await this.errorSiHay(actor, sql`
      select private.modificar_perfil_y_alcance_plataforma(
        ${empresa}::bigint, ${objetivo}::uuid, ${perfil}, array[${ids}]::bigint[]) as error
    `);
  }

  async editarNombre(actor: ContextoUsuario, objetivo: UsuarioId, nombres: string, apellido: string): Promise<void> {
    await this.errorSiHay(actor, sql`
      select private.editar_nombre_usuario(${objetivo}::uuid, ${nombres}, ${apellido}) as error
    `);
  }

  async correoParaRecuperacion(actor: ContextoUsuario, objetivo: UsuarioId): Promise<string | null> {
    const [fila] = await this.ejecutar<{ email: string | null }>(
      actor,
      sql`select private.correo_para_recuperacion_plataforma(${objetivo}::uuid) as email`,
    );
    return fila?.email ?? null;
  }

  private async errorSiHay(actor: ContextoUsuario, consulta: ReturnType<typeof sql>): Promise<void> {
    const [fila] = await this.ejecutar<{ error: string | null }>(actor, consulta);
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
