import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { EmpleadoEnListado, FiltrosEmpleados, OpcionesListadoEmpleados } from "@/application/personal/ListarEmpleados";
import type { EventoLegajo, LegajoDetalle } from "@/application/personal/ConsultarLegajo";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";

export class DrizzleLectorEmpleados {
  constructor(private readonly db: PostgresJsDatabase) {}

  async consultar(actor: ContextoUsuario, id: EmpleadoId, historiaCompleta = false): Promise<LegajoDetalle | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [legajo] = await tx.execute<Omit<LegajoDetalle, "historia">>(sql`
        select id::text, legajo, nombres, apellido, dni, unidad, categoria,
          fecha_ingreso::text as "fechaIngreso", fecha_egreso::text as "fechaEgreso"
        from private.consultar_legajo(${id}::bigint)
      `);
      if (!legajo) return null;
      const historia = await tx.execute<EventoLegajo>(sql`
        select id, tipo, nombre, desde::text, hasta::text
        from private.historia_asignaciones_legajo(${id}::bigint, ${historiaCompleta}::boolean)
      `);
      return { ...legajo, historia };
    });
  }

  async listar(actor: ContextoUsuario, busqueda: string, filtros: FiltrosEmpleados): Promise<readonly EmpleadoEnListado[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      return tx.execute<EmpleadoEnListado>(sql`
        select id::text, legajo, nombres, apellido, dni, unidad, categoria,
          fecha_ingreso::text as "fechaIngreso", fecha_egreso::text as "fechaEgreso"
        from private.filtrar_empleados(${busqueda}, ${filtros.unidadId ?? null}::bigint,
          ${filtros.categoriaId ?? null}::bigint, ${filtros.estado ?? null})
      `);
    });
  }

  async opciones(actor: ContextoUsuario): Promise<OpcionesListadoEmpleados> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [opciones] = await tx.execute<OpcionesListadoEmpleados & Record<string, unknown>>(sql`
        with visibles as (select * from private.filtrar_empleados('', null, null, null))
        select
          coalesce((select jsonb_agg(jsonb_build_object('id', id::text, 'nombre', nombre) order by nombre, id)
            from (select distinct unidad_id as id, unidad as nombre from visibles where unidad_id is not null) u), '[]') as unidades,
          coalesce((select jsonb_agg(jsonb_build_object('id', id::text, 'nombre', nombre) order by nombre, id)
            from (select distinct categoria_id as id, categoria as nombre from visibles where categoria_id is not null) c), '[]') as categorias
      `);
      return opciones ?? { unidades: [], categorias: [] };
    });
  }
}
