import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  DatosEntregaCertificado,
  DatosReingreso,
  PendientesLegajoVista,
} from "@/application/personal/GestionarVinculoLaboral";
import { diasHabilesRestantes } from "@/domain/personal/VinculoLaboral";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/** TK-77 · RN-LEG-01 a 06: reingreso, registración, certificados y pendientes. */
export class DrizzleVinculoLaboral {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async reingresar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosReingreso): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.registrar_reingreso(${empleadoId}::bigint, ${datos.fechaReingreso}::date,
        ${datos.unidadId}::bigint, ${datos.categoriaId}::bigint) as error
    `);
  }

  async guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, constancia: string): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.guardar_constancia_registracion(${empleadoId}::bigint, ${constancia}) as error
    `);
  }

  async registrar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosEntregaCertificado): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.registrar_entrega_certificado(${empleadoId}::bigint, ${datos.tipo}, ${datos.canal},
        ${datos.fechaEntrega}::date, ${datos.evidencia}) as error
    `);
  }

  async consultar(actor: ContextoUsuario, hoy: string): Promise<PendientesLegajoVista> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        datos: {
          altasPendientes: PendientesLegajoVista["altasPendientes"][number][];
          certificadosPendientes: (PendientesLegajoVista["certificadosPendientes"][number] & { venceEl: string })[];
        } | null;
      }>(sql`select private.pendientes_legajo() as datos`);
      const datos = fila?.datos;
      return {
        altasPendientes: (datos?.altasPendientes ?? []).map((a) => ({
          empleadoId: Number(a.empleadoId),
          legajo: String(a.legajo),
          empleado: String(a.empleado),
          fechaIngreso: String(a.fechaIngreso),
          finPrueba: a.finPrueba ? String(a.finPrueba) : null,
        })),
        certificadosPendientes: (datos?.certificadosPendientes ?? []).map((c) => ({
          empleadoId: Number(c.empleadoId),
          legajo: String(c.legajo),
          empleado: String(c.empleado),
          fechaEgreso: String(c.fechaEgreso),
          venceEl: String(c.venceEl),
          diasHabilesRestantes: diasHabilesRestantes(hoy, String(c.venceEl)),
        })),
      };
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
