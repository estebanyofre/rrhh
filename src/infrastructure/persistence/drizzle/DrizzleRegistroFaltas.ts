import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DatosRegistroFalta } from "@/application/disciplina/RegistrarFalta";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { FaltaDelMes } from "@/application/disciplina/FaltaDelMes";
import { idDe, type EmpleadoId, type IdDe } from "@/domain/shared/Ids";
import { propagarErrorPeriodoPagado } from "./errorPeriodoPagado";
import { DrizzleGeneracionPlanilla } from "./DrizzleGeneracionPlanilla";

type Opcion = { id: string; nombre: string };

export class DrizzleRegistroFaltas {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultarDisciplinaLegajo(actor: ContextoUsuario, empleado: EmpleadoId, seccion: "faltas" | "sanciones") {
    exigirPermiso(actor, "disciplina:leer");
    exigirPermiso(actor, "personal:leer");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ registros: {
        id: string; titulo: string; desde: string; hasta: string; estado: string; nivel?: string;
      }[] | null }>(sql`select private.disciplina_del_legajo(${empleado}::bigint, ${seccion}) as registros`);
      return fila?.registros ?? null;
    });
  }

  async borrar(actor: ContextoUsuario, falta: IdDe<"Falta">): Promise<string[]> {
    exigirPermiso(actor, "faltas:revisar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ resultado: { rutas?: string[]; error?: string; periodos?: number[]; empleadoId?: number } }>(sql`
        select private.borrar_falta_y_preparar_regeneracion(${falta}::bigint) as resultado
      `);
      if (fila?.resultado.error) throw new DomainError(fila.resultado.error);
      if (!fila?.resultado.rutas || !fila.resultado.periodos || !fila.resultado.empleadoId) {
        throw new Error("No se obtuvo el resultado del borrado.");
      }
      const { rutas, periodos, empleadoId } = fila.resultado;
      const planillas = new DrizzleGeneracionPlanilla(tx);
      for (const periodo of periodos) {
        await planillas.regenerarPorFalta(actor, idDe<"PeriodoLiquidacion">(periodo), idDe<"Empleado">(empleadoId));
      }
      return rutas;
    }).catch(propagarErrorPeriodoPagado);
  }

  async detalleRevision(actor: ContextoUsuario, falta: IdDe<"Falta">) {
    exigirPermiso(actor, "faltas:revisar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        estado: string; justificacion: string | null; motivo: string | null;
        empleado: string; tipo: string; desde: string; hasta: string;
      }>(sql`select * from private.detalle_revision_falta(${falta}::bigint)`);
      return fila ?? null;
    });
  }

  async revisar(actor: ContextoUsuario, falta: IdDe<"Falta">, aprobar: boolean, motivo?: string): Promise<void> {
    exigirPermiso(actor, "faltas:revisar");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.revisar_justificacion(${falta}::bigint, ${aprobar}::boolean, ${motivo ?? null}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la revisión.");
      if (fila.error) throw new DomainError(fila.error);
    }).catch(propagarErrorPeriodoPagado);
  }

  async listarMes(actor: ContextoUsuario, inicio: string): Promise<FaltaDelMes[]> {
    exigirPermiso(actor, "disciplina:leer");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ faltas: FaltaDelMes[] }>(sql`
        select private.faltas_del_mes(${inicio}::date) as faltas
      `);
      return fila?.faltas ?? [];
    });
  }

  async opciones(actor: ContextoUsuario) {
    exigirPermiso(actor, "faltas:registrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ opciones: { empleados: Opcion[]; tipos: Opcion[] } }>(sql`
        select private.opciones_registrar_falta() as opciones
      `);
      return fila?.opciones ?? { empleados: [], tipos: [] };
    });
  }

  async guardar(actor: ContextoUsuario, datos: DatosRegistroFalta): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_falta(${datos.empleadoId}::bigint, ${datos.tipoFaltaId}::bigint,
          ${datos.desde}::date, ${datos.hasta}::date) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado del registro de la falta.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}
