import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { AltaCategoria, RegistroCategorias } from "@/application/personal/CrearCategoria";
import type { DatosEdicionCategoria, RegistroEdicionCategoria } from "@/application/personal/EditarCategoria";
import type { CategoriaResumen } from "@/application/personal/ListarCategorias";
import type { HistorialCategoria, PrecioCategoriaResumen } from "@/application/personal/ConsultarHistorialCategoria";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type IdDe } from "@/domain/shared/Ids";
import { categorias, categoriaPrecios } from "./schema/categorias";
import { DrizzleOrganizacionRepository } from "./DrizzleOrganizacionRepository";

export class DrizzleRegistroCategorias implements RegistroCategorias, RegistroEdicionCategoria {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async desactivar(actor: ContextoUsuario, id: IdDe<"Categoria">): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
        await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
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
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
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

  /**
   * UC-10: corrige el nombre y el precio vigente en el lugar (RN-CAT-07, RN-CAT-10).
   * Nunca toca un precio cerrado: la fecha nueva no puede solapar al anterior y un
   * precio que ya usó una línea de planilla no se corrige (para eso está UC-11).
   */
  async editar(actor: ContextoUsuario, datos: DatosEdicionCategoria): Promise<void> {
    try {
      await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
        await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
        const [bloqueo] = await tx.execute<{ bloqueada: boolean }>(sql`
          select private.bloquear_categoria_para_precio(${datos.categoriaId}::bigint) as bloqueada
        `);
        if (!bloqueo?.bloqueada) throw new DomainError("CAT-NO-ENCONTRADA");

        const [renombrada] = await tx.execute<{ id: string }>(sql`
          update ${categorias} set nombre = ${datos.nombre} where id = ${datos.categoriaId} returning id::text
        `);
        if (!renombrada) throw new DomainError("CAT-NO-ENCONTRADA");
        if (datos.importeCentavos === undefined || datos.vigenteDesde === undefined) return;

        const [vigente] = await tx.execute<{ id: string; importe: string; vigenteDesde: string }>(sql`
          select id::text, importe::text, vigente_desde::text as "vigenteDesde"
          from ${categoriaPrecios}
          where categoria_id = ${datos.categoriaId} and vigente_hasta is null
        `);
        if (!vigente) throw new DomainError("CAT-SIN-PRECIO-VIGENTE");

        const [solapado] = await tx.execute<{ solapado: boolean }>(sql`
          select exists (
            select 1 from ${categoriaPrecios} p
            where p.categoria_id = ${datos.categoriaId} and p.id <> ${vigente.id}::bigint
              and p.vigente_hasta >= ${datos.vigenteDesde}::date
          ) as solapado
        `);
        if (solapado?.solapado) throw new DomainError("CAT-VIGENCIA-SOLAPADA");

        const centavosActuales = Math.round(Number(vigente.importe) * 100);
        const cambiaPrecio =
          centavosActuales !== datos.importeCentavos || vigente.vigenteDesde !== datos.vigenteDesde;
        if (cambiaPrecio) {
          const [enUso] = await tx.execute<{ enUso: boolean }>(sql`
            select private.precio_categoria_en_uso(${vigente.id}::bigint) as "enUso"
          `);
          if (enUso?.enUso) throw new DomainError("CAT-PRECIO-EN-USO");
        }

        const [corregido] = await tx.execute<{ id: string }>(sql`
          update ${categoriaPrecios}
          set importe = ${datos.importeCentavos}::numeric / 100,
              vigente_desde = ${datos.vigenteDesde}::date
          where id = ${vigente.id}::bigint and vigente_hasta is null
          returning id::text
        `);
        if (!corregido) throw new DomainError("CAT-SIN-PRECIO-VIGENTE");
      });
    } catch (error) {
      // Carrera contra el alta de una línea: el trigger de la base frena la corrección.
      const causa = error instanceof Error ? error.cause : null;
      const mensajes = [error, causa].map((e) => (e instanceof Error ? e.message : ""));
      if (mensajes.some((mensaje) => mensaje.includes("CAT-PRECIO-EN-USO"))) {
        throw new DomainError("CAT-PRECIO-EN-USO");
      }
      throw error;
    }
  }

  async listar(actor: ContextoUsuario) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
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
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [categoria] = await tx.execute<Omit<HistorialCategoria, "precios">>(sql`
        select id::text, codigo, nombre, modalidad, activa
        from ${categorias} where id = ${id}
      `);
      if (!categoria) return null;
      const precios = await tx.execute<PrecioCategoriaResumen>(sql`
        select p.id::text, p.importe::text, p.vigente_desde::text as "vigenteDesde",
          p.vigente_hasta::text as "vigenteHasta", p.motivo,
          private.precio_categoria_en_uso(p.id) as "enUso"
        from ${categoriaPrecios} p where p.categoria_id = ${id}
        order by p.vigente_desde desc, p.id desc
      `);
      return { ...categoria, precios };
    });
  }
}
