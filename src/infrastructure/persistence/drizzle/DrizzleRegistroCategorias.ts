import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { AltaCategoria, RegistroCategorias } from "@/application/personal/CrearCategoria";
import type { CategoriaResumen } from "@/application/personal/ListarCategorias";
import type { HistorialCategoria, PrecioCategoriaResumen } from "@/application/personal/ConsultarHistorialCategoria";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type IdDe } from "@/domain/shared/Ids";
import { categorias, categoriaPrecios } from "./schema/categorias";
import { DrizzleOrganizacionRepository } from "./DrizzleOrganizacionRepository";

export class DrizzleRegistroCategorias implements RegistroCategorias {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async desactivar(actor: ContextoUsuario, id: IdDe<"Categoria">): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
        const [categoria] = await tx.execute<{ id: string }>(sql`
          update ${categorias} set activa = false where id = ${id} returning id::text
        `);
        return Boolean(categoria);
      });
    } catch (error) {
      const causa = error instanceof Error ? error.cause : null;
      if (causa && typeof causa === "object" &&
          "constraint_name" in causa && causa.constraint_name === "categorias_sin_empleados_vigentes") {
        throw new DomainError("CAT-CON-EMPLEADOS");
      }
      throw error;
    }
  }

  async registrarConPrimerPrecio(actor: ContextoUsuario, datos: AltaCategoria) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const empresaId = datos.empresaId ?? await new DrizzleOrganizacionRepository(tx).obtenerEmpresaUnica();
      if (!empresaId) throw new DomainError("ORG-EMPRESA-NO-CONFIGURADA");
      const [categoria] = await tx.execute<{ id: string }>(sql`
        insert into ${categorias} (empresa_id, codigo, nombre, modalidad)
        values (${empresaId}, ${datos.codigo}, ${datos.nombre}, ${datos.modalidad}::modalidad_categoria)
        on conflict (empresa_id, codigo) do nothing
        returning id::text as id
      `);
      if (!categoria) throw new DomainError("CAT-CODIGO-DUPLICADO", { codigo: datos.codigo });

      await tx.execute(sql`
        insert into ${categoriaPrecios} (categoria_id, importe, vigente_desde)
        values (${categoria.id}::bigint, ${datos.importeCentavos}::numeric / 100, ${datos.vigenteDesde}::date)
      `);
      return idDe<"Categoria">(Number(categoria.id));
    });
  }

  async listar(actor: ContextoUsuario) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      return tx.execute<CategoriaResumen>(sql`
        select c.id::text, c.codigo, c.nombre, c.modalidad, c.activa,
          p.importe::text, p.vigente_desde::text as "vigenteDesde"
        from ${categorias} c
        left join ${categoriaPrecios} p on p.categoria_id = c.id and p.vigente_hasta is null
        order by c.codigo, c.id
      `);
    });
  }

  async consultarHistorial(actor: ContextoUsuario, id: IdDe<"Categoria">): Promise<HistorialCategoria | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [categoria] = await tx.execute<Omit<HistorialCategoria, "precios">>(sql`
        select id::text, codigo, nombre, modalidad, activa
        from ${categorias} where id = ${id}
      `);
      if (!categoria) return null;
      const precios = await tx.execute<PrecioCategoriaResumen>(sql`
        select id::text, importe::text, vigente_desde::text as "vigenteDesde",
          vigente_hasta::text as "vigenteHasta", motivo
        from ${categoriaPrecios} where categoria_id = ${id}
        order by vigente_desde desc, id desc
      `);
      return { ...categoria, precios };
    });
  }
}
