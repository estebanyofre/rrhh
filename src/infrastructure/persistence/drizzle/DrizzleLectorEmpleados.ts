import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { EmpleadoEnListado, FiltrosEmpleados, OpcionesListadoEmpleados } from "@/application/personal/ListarEmpleados";
import type {
  PropositoBusquedaEmpleado, ResultadoBusquedaEmpleados,
} from "@/application/personal/BuscarEmpleados";
import type { EventoLegajo, LegajoDetalle } from "@/application/personal/ConsultarLegajo";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";

export class DrizzleLectorEmpleados {
  constructor(private readonly db: PostgresJsDatabase) {}

  async consultar(actor: ContextoUsuario, id: EmpleadoId, historiaCompleta = false): Promise<LegajoDetalle | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [legajo] = await tx.execute<Omit<LegajoDetalle, "historia">>(sql`
        select id::text, legajo, nombres, apellido, dni, unidad, categoria, telefono,
          regimen_laboral as "regimenLaboral",
          forma_pago as "formaPago", porcentaje_mt::double precision as "porcentajeMt",
          servicio_validado as "servicioValidado",
          registracion_estado as "registracionEstado",
          registracion_constancia as "registracionConstancia",
          fin_prueba::text as "finPrueba", antiguedad_reconocida_dias as "antiguedadReconocidaDias",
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
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      return tx.execute<EmpleadoEnListado>(sql`
        select id::text, legajo, nombres, apellido, dni, unidad, categoria,
          fecha_ingreso::text as "fechaIngreso", fecha_egreso::text as "fechaEgreso"
        from private.filtrar_empleados(${busqueda}, ${filtros.unidadId ?? null}::bigint,
          ${filtros.categoriaId ?? null}::bigint, ${filtros.estado ?? null})
      `);
    });
  }

  /**
   * M1.1: búsqueda para elegir un empleado en un formulario. El permiso del
   * propósito ya lo verificó la aplicación; la función SQL vuelve a verificar
   * permiso, alcance y elegibilidad antes de leer (segunda barrera).
   */
  async buscar(
    actor: ContextoUsuario,
    proposito: PropositoBusquedaEmpleado,
    busqueda: string,
    pagina: number,
    porPagina: number,
  ): Promise<ResultadoBusquedaEmpleados> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const paginaBuscada = (pagina: number) => tx.execute<{ id: string; legajo: string; apellido: string; nombres: string; total: string | number }>(sql`
        select id::text, legajo, apellido, nombres, total
        from private.buscar_empleados_para_seleccion(${busqueda}, ${proposito}, ${pagina}, ${porPagina})
      `);
      const filas = [...await paginaBuscada(pagina)];
      let total = filas[0] ? Number(filas[0].total) : 0;
      if (filas.length === 0 && pagina > 1) {
        // Página más allá de los resultados: el total sigue siendo el de la búsqueda.
        const primera = [...await paginaBuscada(1)];
        total = primera[0] ? Number(primera[0].total) : 0;
      }
      return {
        resultados: filas.map(({ id, legajo, apellido, nombres }) => ({ id, legajo, apellido, nombres })),
        total,
        pagina,
        paginas: Math.max(1, Math.ceil(total / porPagina)),
      };
    });
  }

  async opciones(actor: ContextoUsuario): Promise<OpcionesListadoEmpleados> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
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
