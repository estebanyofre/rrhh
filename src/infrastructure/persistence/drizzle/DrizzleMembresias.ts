import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { MembresiaVista, RegistroMembresias } from "@/application/identidad/Membresias";
import { DomainError } from "@/domain/shared/DomainError";
import { esCodigoDePerfil } from "@/domain/identidad/Perfil";
import { empresaId as aEmpresaId, type EmpresaId, type UsuarioId } from "@/domain/shared/Ids";

/** TK-39: membresias del usuario de la sesion (pagina de eleccion, UC-55/58). */
export class DrizzleMembresias implements RegistroMembresias {
  constructor(private readonly db: PostgresJsDatabase) {}

  async misEmpresas(usuarioId: UsuarioId): Promise<readonly MembresiaVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${usuarioId}, true)`);
      const filas = await tx.execute<{
        empresa_id: string | number;
        nombre: string;
        nombre_fantasia: string | null;
        perfil: string;
        estado: string;
        empresa_activa: boolean;
      }>(sql`select * from private.mis_empresas()`);
      return filas.map((fila) => {
        if (!esCodigoDePerfil(fila.perfil)) throw new Error("Perfil de membresia desconocido");
        return {
          empresaId: aEmpresaId(Number(fila.empresa_id)),
          nombre: fila.nombre,
          nombreFantasia: fila.nombre_fantasia,
          perfil: fila.perfil,
          estado: fila.estado,
          empresaActiva: fila.empresa_activa,
        };
      });
    });
  }

  async aceptar(usuarioId: UsuarioId, empresaId: EmpresaId): Promise<void> {
    await this.operacion(usuarioId, sql`select private.aceptar_membresia(${empresaId}::bigint) as error`);
  }

  async rechazar(usuarioId: UsuarioId, empresaId: EmpresaId): Promise<void> {
    await this.operacion(usuarioId, sql`select private.rechazar_membresia(${empresaId}::bigint) as error`);
  }

  async registrarAcceso(usuarioId: UsuarioId, empresaId: EmpresaId): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${usuarioId}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${empresaId}, true)`);
      await tx.execute(sql`select private.registrar_ultimo_acceso(${empresaId}::bigint)`);
    });
  }

  private async operacion(usuarioId: UsuarioId, consulta: ReturnType<typeof sql>) {
    const [fila] = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${usuarioId}, true)`);
      return tx.execute<{ error: string | null }>(consulta);
    });
    if (fila?.error) throw new DomainError(fila.error);
  }
}
