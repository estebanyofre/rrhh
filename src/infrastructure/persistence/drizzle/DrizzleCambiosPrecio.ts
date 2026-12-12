import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { CambioPrecioCategoria, RegistroCambiosPrecio } from "@/application/personal/CambiarPrecioCategoria";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { categoriaPrecios } from "./schema/categorias";

export class DrizzleCambiosPrecio implements RegistroCambiosPrecio {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async cambiar(actor: ContextoUsuario, datos: CambioPrecioCategoria): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [bloqueo] = await tx.execute<{ bloqueada: boolean }>(sql`
        select private.bloquear_categoria_para_precio(${datos.categoriaId}::bigint) as bloqueada
      `);
      if (!bloqueo?.bloqueada) throw new DomainError("CAT-SIN-PRECIO-VIGENTE");

      const [vigente] = await tx.execute<{ id: string; posterior: boolean }>(sql`
        select id::text, ${datos.vigenteDesde}::date > vigente_desde as posterior
        from ${categoriaPrecios}
        where categoria_id = ${datos.categoriaId} and vigente_hasta is null
      `);
      if (!vigente) throw new DomainError("CAT-SIN-PRECIO-VIGENTE");
      if (!vigente.posterior) throw new DomainError("CAT-VIGENCIA-SOLAPADA");

      const [cerrado] = await tx.execute<{ id: string }>(sql`
        update ${categoriaPrecios} set vigente_hasta = ${datos.vigenteDesde}::date - 1
        where id = ${vigente.id}::bigint and vigente_hasta is null
        returning id::text
      `);
      if (!cerrado) throw new DomainError("CAT-VIGENCIA-SOLAPADA");
      await tx.execute(sql`
        insert into ${categoriaPrecios} (categoria_id, importe, vigente_desde, motivo)
        values (${datos.categoriaId}, ${datos.importeCentavos}::numeric / 100,
          ${datos.vigenteDesde}::date, ${datos.motivo ?? null})
      `);
      const [periodo] = await tx.execute<{ ultimo: string | null }>(sql`
        select private.ultimo_dia_periodo_pagado('CATEGORIA', ${datos.categoriaId}::bigint)::text as ultimo
      `);
      return periodo?.ultimo ?? null;
    });
  }
}
