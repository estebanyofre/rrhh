import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";

type Opcion = { id: string; nombre: string };
type Consulta = {
  empleados: Opcion[];
  niveles: Opcion[];
  sanciones: { id: string; empleado: string; titulo: string; nivel: string; aplicacion: string; vencimiento: string; estado: string }[];
};

export class DrizzleRegistroSanciones {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async anular(actor: ContextoUsuario, sancion: IdDe<"Sancion">, motivo: string): Promise<void> {
    exigirPermiso(actor, "sanciones:anular");
    if (actor.perfil !== "RRHH") throw new DomainError("AUT-SIN-PERMISO");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.anular_sancion(${sancion}::bigint, ${motivo}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la anulación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario): Promise<Consulta> {
    exigirPermiso(actor, "disciplina:leer");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: Consulta }>(sql`select private.consultar_sanciones() as datos`);
      return fila?.datos ?? { empleados: [], niveles: [], sanciones: [] };
    });
  }

  async registrar(actor: ContextoUsuario, datos: {
    empleado: EmpleadoId; nivel: IdDe<"NivelSancion">; hecho: string; aplicacion: string; titulo: string; descripcion: string | null;
  }) {
    exigirPermiso(actor, "sanciones:registrar");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_sancion(${datos.empleado}::bigint, ${datos.nivel}::bigint,
          ${datos.hecho}::date, ${datos.aplicacion}::date, ${datos.titulo}, ${datos.descripcion}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado del registro de sanción.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}
