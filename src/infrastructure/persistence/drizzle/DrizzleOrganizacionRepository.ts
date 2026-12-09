import { and, asc, eq, sql } from "drizzle-orm";
import type { NuevaUnidadNegocio, OrganizacionRepository } from "@/domain/organizacion/repositories/OrganizacionRepository";
import type { UnidadNegocio } from "@/domain/organizacion/UnidadNegocio";
import { DomainError } from "@/domain/shared/DomainError";
import { empresaId, idDe, type UnidadNegocioId } from "@/domain/shared/Ids";
import { empresas, unidadesNegocio } from "./schema/organizacion";
import type { Transaccion } from "./transaccion";

/** Repositorio de Organización dentro de una transacción ya abierta. */
export class DrizzleOrganizacionRepository implements OrganizacionRepository {
  constructor(private readonly tx: Transaccion) {}

  async desactivarUnidad(id: UnidadNegocioId): Promise<boolean> {
    try {
      const [actualizada] = await this.tx.update(unidadesNegocio)
        .set({ activa: false, actualizadoEn: sql`statement_timestamp()` })
        .where(and(eq(unidadesNegocio.id, id), eq(unidadesNegocio.activa, true)))
        .returning({ id: unidadesNegocio.id });
      if (actualizada) return true;
    } catch (error) {
      const causa = error instanceof Error ? error.cause : null;
      if (causa && typeof causa === "object" &&
          "constraint_name" in causa && causa.constraint_name === "unidades_negocio_sin_empleados_vigentes") {
        throw new DomainError("ORG-UNIDAD-CON-EMPLEADOS");
      }
      throw error;
    }

    const [inactiva] = await this.tx.select({ id: unidadesNegocio.id }).from(unidadesNegocio)
      .where(and(eq(unidadesNegocio.id, id), eq(unidadesNegocio.activa, false)));
    return Boolean(inactiva);
  }

  async renombrarUnidad(id: UnidadNegocioId, nombre: string): Promise<boolean> {
    const filas = await this.tx.update(unidadesNegocio)
      .set({ nombre, actualizadoEn: sql`statement_timestamp()` })
      .where(eq(unidadesNegocio.id, id))
      .returning({ id: unidadesNegocio.id });
    return filas.length > 0;
  }

  async obtenerEmpresaUnica() {
    const filas = await this.tx.select({ id: empresas.id }).from(empresas).limit(2);
    return filas.length === 1 && filas[0] ? empresaId(filas[0].id) : null;
  }

  async registrarUnidad(unidad: NuevaUnidadNegocio) {
    // El INSERT nombra solo las columnas que rrhh_app tiene permiso de escribir.
    const [creada] = await this.tx.execute<{ id: string }>(sql`
      insert into ${unidadesNegocio} (empresa_id, codigo, nombre)
      values (${unidad.empresaId}, ${unidad.codigo}, ${unidad.nombre})
      on conflict (empresa_id, codigo) do nothing
      returning id::text as id
    `);
    return creada ? idDe<"UnidadNegocio">(Number(creada.id)) : null;
  }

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
