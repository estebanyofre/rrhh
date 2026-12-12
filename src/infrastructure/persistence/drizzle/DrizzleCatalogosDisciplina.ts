import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import { DomainError } from "@/domain/shared/DomainError";
import { DrizzleOrganizacionRepository } from "./DrizzleOrganizacionRepository";

type DatosCatalogo = { nombre: string; activo: boolean };
export type EdicionCatalogo = DatosCatalogo & (
  { tipo: "falta"; descuenta: boolean; certificado: boolean } |
  { tipo: "nivel"; peso: number; meses: number }
);
type Fila<T> = Omit<T, "tipo"> & { id: string; codigo: string };
type Catalogos = {
  faltas: Fila<Extract<EdicionCatalogo, { tipo: "falta" }>>[];
  niveles: Fila<Extract<EdicionCatalogo, { tipo: "nivel" }>>[];
};

export class DrizzleCatalogosDisciplina {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultar(actor: ContextoUsuario) {
    exigirPermiso(actor, "disciplina:administrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const empresa = await new DrizzleOrganizacionRepository(tx).obtenerEmpresaUnica();
      if (!empresa) return null;
      const [fila] = await tx.execute<{ catalogos: Catalogos | null }>(sql`
        select private.consultar_catalogos_disciplina(${empresa}::bigint) as catalogos
      `);
      return fila?.catalogos ?? null;
    });
  }

  async editar(actor: ContextoUsuario, id: string, datos: EdicionCatalogo) {
    exigirPermiso(actor, "disciplina:administrar");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.editar_catalogo_disciplina(${datos.tipo}, ${id}::bigint, ${JSON.stringify(datos)}::jsonb) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la edición.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}
