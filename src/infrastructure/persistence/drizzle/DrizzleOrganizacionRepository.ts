import { asc } from "drizzle-orm";
import type { OrganizacionRepository } from "@/domain/organizacion/repositories/OrganizacionRepository";
import type { UnidadNegocio } from "@/domain/organizacion/UnidadNegocio";
import { empresaId, idDe } from "@/domain/shared/Ids";
import { unidadesNegocio } from "./schema/organizacion";
import type { Transaccion } from "./transaccion";

/** Repositorio de Organización dentro de una transacción ya abierta. */
export class DrizzleOrganizacionRepository implements OrganizacionRepository {
  constructor(private readonly tx: Transaccion) {}

  async listarUnidades(): Promise<readonly UnidadNegocio[]> {
    const filas = await this.tx
      .select()
      .from(unidadesNegocio)
      .orderBy(asc(unidadesNegocio.codigo), asc(unidadesNegocio.id));
    return filas.map((fila) => ({
      id: idDe<"UnidadNegocio">(fila.id),
      empresaId: empresaId(fila.empresaId),
      codigo: fila.codigo,
      nombre: fila.nombre,
      activa: fila.activa,
    }));
  }
}
