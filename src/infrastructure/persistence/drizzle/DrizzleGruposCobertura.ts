import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { type EmpresaId, type EmpleadoId } from "@/domain/shared/Ids";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import type {
  GrupoCoberturaParaGuardar, GrupoCoberturaVista, RegistroGruposCobertura,
} from "@/application/vacaciones/GestionarGruposCobertura";

interface GruposConfigPlano {
  grupoId: number; nombre: string; minimo: number; activo: boolean;
  integrantes: { empleadoId: number; legajo: string; nombreCompleto: string }[];
}

interface ConflictosPlano {
  grupos: { grupoId: number; nombre: string; minimo: number }[];
  integrantes: { grupoId: number; empleadoId: number; fechaIngreso: string; fechaEgreso: string | null }[];
  aprobadas: { empleadoId: number; fechaDesde: string; fechaHasta: string }[];
}

/** UC-44 (M3.1): persistencia de grupos de cobertura con vacaciones:administrar. */
export class DrizzleGruposCobertura implements RegistroGruposCobertura {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: GrupoCoberturaParaGuardar): Promise<void> {
    const integrantes = sql.join(datos.integrantes.map((id) => sql`${id}::bigint`), sql`, `);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_grupo_vacacional(${datos.empresaId}::bigint,
          ${datos.grupoId}::bigint, ${datos.nombre}, ${datos.minimo}::smallint,
          ${datos.activo}, array[${integrantes}]::bigint[]) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado del guardado del grupo.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async desactivar(actor: ContextoUsuario, grupoId: number): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.desactivar_grupo_vacacional(${grupoId}::bigint) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la desactivación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly GrupoCoberturaVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: GruposConfigPlano[] | null }>(sql`
        select private.grupos_vacacionales_config(${empresaId}::bigint) as datos`);
      return (fila?.datos ?? []).map((grupo) => ({
        grupoId: Number(grupo.grupoId), nombre: String(grupo.nombre),
        minimo: Number(grupo.minimo), activo: Boolean(grupo.activo),
        integrantes: (grupo.integrantes ?? []).map((i) => ({
          empleadoId: Number(i.empleadoId), legajo: String(i.legajo),
          nombreCompleto: String(i.nombreCompleto),
        })),
      }));
    });
  }

  async datosConflictos(
    actor: ContextoUsuario, empresaId: EmpresaId, desde: string, hasta: string,
  ): Promise<readonly {
    grupo: { grupoId: number; nombre: string; minimo: number;
      integrantes: readonly { empleadoId: number; fechaIngreso: string; fechaEgreso: string | null }[] };
    aprobadas: readonly { empleadoId: number; fechaDesde: string; fechaHasta: string }[];
  }[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: ConflictosPlano | null }>(sql`
        select private.datos_conflictos_cobertura(${empresaId}::bigint,
          ${desde}::date, ${hasta}::date) as datos`);
      const plano = fila?.datos;
      const grupos = plano?.grupos ?? [];
      const integrantes = plano?.integrantes ?? [];
      const aprobadas = plano?.aprobadas ?? [];
      return grupos.map((grupo) => ({
        grupo: {
          grupoId: Number(grupo.grupoId), nombre: String(grupo.nombre), minimo: Number(grupo.minimo),
          integrantes: integrantes
            .filter((i) => Number(i.grupoId) === Number(grupo.grupoId))
            .map((i) => ({
              empleadoId: Number(i.empleadoId), fechaIngreso: String(i.fechaIngreso),
              fechaEgreso: i.fechaEgreso === null ? null : String(i.fechaEgreso),
            })),
        },
        aprobadas: aprobadas.map((rango) => ({
          empleadoId: Number(rango.empleadoId), fechaDesde: String(rango.fechaDesde),
          fechaHasta: String(rango.fechaHasta),
        })),
      }));
    });
  }

  async horariosDeEmpleado(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly VigenciaHorario[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: readonly VigenciaHorario[] | null }>(sql`
        select private.horarios_de_empleado(${empleadoId}::bigint) as datos`);
      return fila?.datos ?? [];
    });
  }
}
