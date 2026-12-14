import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { AsignacionLaboralDatos } from "@/application/personal/AsignarRegimenLaboral";
import type {
  AltaEstablecimiento, EstablecimientoVista,
} from "@/application/personal/GestionarEstablecimientos";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EstablecimientoId } from "@/domain/shared/Ids";

/**
 * TK-70 · UC-82/83: establecimientos y asignación laboral contra las
 * funciones privadas (RN-LAB-01 a RN-LAB-05). La aplicación ya verificó
 * permiso; la función SQL vuelve a verificarlo antes de leer o escribir.
 */
export class DrizzleAsignacionLaboral {
  constructor(private readonly db: PostgresJsDatabase) {}

  async asignarLaboral(actor: ContextoUsuario, datos: AsignacionLaboralDatos): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_asignacion_laboral(${datos.empleadoId}::bigint,
          ${datos.establecimientoId}::bigint, ${datos.regimen}, ${datos.convenio},
          ${datos.fuente}, ${datos.validadoPor}, ${datos.vigenteDesde}::date,
          ${datos.motivo}) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado de la asignación laboral");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }

  async guardarEstablecimiento(actor: ContextoUsuario, datos: AltaEstablecimiento): Promise<EstablecimientoId> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ id: number | string | null; error: string | null }>(sql`
        select * from private.guardar_establecimiento(${datos.codigo}, ${datos.nombre},
          ${datos.jurisdiccion})
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado del alta de establecimiento");
      if (resultado.error) throw new DomainError(resultado.error);
      if (resultado.id === null) throw new Error("El alta de establecimiento no devolvió el identificador");
      return idDe<"Establecimiento">(Number(resultado.id));
    });
  }

  async desactivarEstablecimiento(actor: ContextoUsuario, id: EstablecimientoId): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.desactivar_establecimiento(${id}::bigint) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado de la desactivación");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }

  async listarEstablecimientos(actor: ContextoUsuario): Promise<readonly EstablecimientoVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ establecimientos: EstablecimientoVista[] | null }>(sql`
        select private.listar_establecimientos() as establecimientos
      `);
      return (fila?.establecimientos ?? []).map((e) => ({
        ...e,
        id: idDe<"Establecimiento">(Number(e.id)),
      }));
    });
  }
}
