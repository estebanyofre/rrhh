import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  ComandoArticulo, ComandoDeposito, ComandoDevolucion, ComandoEntrega, ComandoEquipo,
  ComandoEditarDeposito, ComandoMovimientoStock, RegistroEntregas,
} from "@/application/entregas/GestionarEntregas";
import type {
  ArticuloVista, DepositoVista, DevolucionVista, EntregasLegajoVista, EquipoVista, ExistenciaVista,
  FiltrosExistencias, LectorEntregas, LineaEntregaVista, MovimientoVista, OpcionArticuloEntrega, OpcionesEntrega, RenovacionVista,
} from "@/application/entregas/ConsultarEntregas";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * Persistencia de entregas y equipos (UC-47 a UC-52). Las escrituras pasan
 * por funciones `private` transaccionales que bloquean saldos y repiten
 * permiso y alcance como segunda barrera; las lecturas dependen de RLS.
 */
export class DrizzleEntregas implements RegistroEntregas, LectorEntregas {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  // --- Escrituras (UC-47 a UC-50) ---

  async crearDeposito(actor: ContextoUsuario, comando: ComandoDeposito): Promise<void> {
    await this.ejecutar(actor, sql`select private.crear_deposito(${comando.codigo}, ${comando.nombre}) as error`);
  }

  async editarDeposito(actor: ContextoUsuario, comando: ComandoEditarDeposito): Promise<void> {
    await this.ejecutar(actor, sql`select private.editar_deposito(${comando.id}::bigint, ${comando.codigo}, ${comando.nombre}) as error`);
  }

  async guardarArticulo(actor: ContextoUsuario, comando: ComandoArticulo): Promise<void> {
    await this.ejecutar(actor, sql`select private.guardar_articulo(${JSON.stringify(comando)}::text::jsonb) as error`);
  }

  async desactivarArticulo(actor: ContextoUsuario, articuloId: number): Promise<void> {
    await this.ejecutar(actor, sql`select private.desactivar_articulo(${articuloId}::bigint) as error`);
  }

  async desactivarDeposito(actor: ContextoUsuario, depositoId: number): Promise<void> {
    await this.ejecutar(actor, sql`select private.desactivar_deposito(${depositoId}::bigint) as error`);
  }

  async registrarEquipo(actor: ContextoUsuario, comando: ComandoEquipo): Promise<void> {
    await this.ejecutar(actor, sql`select private.registrar_equipo(${JSON.stringify(comando)}::text::jsonb) as error`);
  }

  async darDeBajaEquipo(actor: ContextoUsuario, equipoId: number, motivo: string | null): Promise<void> {
    await this.ejecutar(actor, sql`select private.baja_equipo(${equipoId}::bigint, ${motivo}) as error`);
  }

  async moverStock(actor: ContextoUsuario, comando: ComandoMovimientoStock): Promise<void> {
    await this.ejecutar(actor, sql`select private.mover_stock(${JSON.stringify(comando)}::text::jsonb) as error`);
  }

  async registrarEntrega(actor: ContextoUsuario, comando: ComandoEntrega): Promise<number> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null; entregaId: string | null }>(sql`
        select error, entrega_id::text as "entregaId" from private.registrar_entrega(
          ${comando.empleadoId}::bigint, ${comando.fecha}::date, ${comando.claveIdempotencia},
          ${comando.observacion ?? null}, ${comando.constanciaDocumentoId ?? null},
          ${JSON.stringify(comando.lineas)}::text::jsonb)`);
      if (!fila) throw new Error("No se obtuvo el resultado de la entrega.");
      if (fila.error) throw new DomainError(fila.error);
      return Number(fila.entregaId);
    });
  }

  async registrarDevolucion(actor: ContextoUsuario, comando: ComandoDevolucion): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.registrar_devolucion(${comando.lineaId}::bigint, ${comando.fecha}::date,
        ${comando.cantidad}, ${comando.estado}, ${comando.depositoId}, ${comando.motivo ?? null}) as error`);
  }

  private async ejecutar(actor: ContextoUsuario, consulta: ReturnType<typeof sql>): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado de la operación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  // --- Lecturas (UC-51 y UC-52) ---

  async depositos(actor: ContextoUsuario): Promise<readonly DepositoVista[]> {
    return this.enTransaccion(actor, async (tx) => tx.execute<DepositoVista & Record<string, unknown>>(sql`
      select id::int as id, codigo, nombre, activo from public.depositos order by nombre`));
  }

  async articulos(actor: ContextoUsuario): Promise<readonly ArticuloVista[]> {
    return this.enTransaccion(actor, async (tx) => {
      const filas = await tx.execute<Omit<ArticuloVista, "variantes"> & { variantes: ArticuloVista["variantes"] }>(sql`
        select a.id::int as id, a.codigo, a.nombre, a.unidad_medida as "unidadMedida", a.seguimiento,
          a.requiere_devolucion as "requiereDevolucion", a.renovacion_meses as "renovacionMeses", a.activo,
          coalesce(jsonb_agg(jsonb_build_object('id', v.id::int, 'codigo', v.codigo) order by v.codigo)
            filter (where v.id is not null), '[]'::jsonb) as variantes
        from public.articulos a
        left join public.articulo_variantes v on v.articulo_id = a.id and v.activo
        group by a.id order by a.nombre`);
      return filas;
    });
  }

  async equipos(actor: ContextoUsuario, busqueda: string): Promise<readonly EquipoVista[]> {
    const q = busqueda.trim().toLowerCase();
    return this.enTransaccion(actor, async (tx) => tx.execute<EquipoVista & Record<string, unknown>>(sql`
      select eq.id::int as id, eq.articulo_id::int as "articuloId", a.nombre as "articuloNombre",
        eq.deposito_id::int as "depositoId", d.nombre as "depositoNombre", eq.codigo_interno as "codigoInterno",
        eq.estado,
        trim(concat_ws(' · ', eq.marca, eq.modelo, eq.serie, eq.imei, eq.patente, eq.chasis)) as detalle,
        asignado.legajo as "empleadoLegajo",
        nullif(trim(asignado.nombres || ' ' || asignado.apellido), '') as "empleadoNombre"
      from public.equipos eq
      join public.articulos a on a.id = eq.articulo_id
      join public.depositos d on d.id = eq.deposito_id
      left join lateral (
        select en.empleado_id
        from public.entregas en
        join public.entrega_lineas l on l.entrega_id = en.id
        where l.equipo_id = eq.id
          and l.cantidad - coalesce((select sum(dv.cantidad) from public.devoluciones dv where dv.entrega_linea_id = l.id), 0) > 0
        order by en.fecha desc, l.id desc limit 1
      ) asig on true
      left join public.empleados asignado on asignado.id = asig.empleado_id
      where ${q} = '' or position(${q} in lower(concat_ws(' ', eq.codigo_interno, eq.marca, eq.modelo,
          eq.serie, eq.imei, eq.patente, eq.chasis, asignado.legajo, asignado.nombres, asignado.apellido))) > 0
      order by a.nombre, eq.codigo_interno
      limit 100`));
  }

  async existencias(actor: ContextoUsuario, filtros: FiltrosExistencias): Promise<readonly ExistenciaVista[]> {
    const q = filtros.busqueda.trim().toLowerCase();
    return this.enTransaccion(actor, async (tx) => tx.execute<ExistenciaVista & Record<string, unknown>>(sql`
      with base as (
        select ex.deposito_id::int as deposito_id, d.nombre as "depositoNombre", ex.articulo_id::int as articulo_id, a.nombre as "articuloNombre",
          v.codigo as "varianteCodigo", a.unidad_medida as "unidadMedida", ex.cantidad
        from public.existencias ex
        join public.depositos d on d.id = ex.deposito_id
        join public.articulos a on a.id = ex.articulo_id
        left join public.articulo_variantes v on v.id = ex.variante_id
        union all
        select eq.deposito_id::int, d.nombre, eq.articulo_id::int, a.nombre, null, a.unidad_medida,
          count(eq.id)::integer
        from public.equipos eq
        join public.depositos d on d.id = eq.deposito_id
        join public.articulos a on a.id = eq.articulo_id
        where eq.estado = 'DISPONIBLE' and eq.activo
        group by eq.deposito_id, d.nombre, eq.articulo_id, a.nombre, a.unidad_medida
      )
      select deposito_id as "depositoId", "depositoNombre", articulo_id as "articuloId", "articuloNombre",
        "varianteCodigo", "unidadMedida", cantidad,
        sum(cantidad) over (partition by articulo_id, "varianteCodigo")::integer as total
      from base
      where (${filtros.depositoId}::bigint is null or deposito_id = ${filtros.depositoId}::bigint)
        and (${filtros.varianteCodigo}::text is null or "varianteCodigo" = ${filtros.varianteCodigo})
        and (${q} = '' or position(${q} in lower("articuloNombre")) > 0)
      order by "articuloNombre", "varianteCodigo" nulls first, "depositoNombre"`));
  }

  async movimientos(actor: ContextoUsuario): Promise<readonly MovimientoVista[]> {
    return this.enTransaccion(actor, async (tx) => tx.execute<MovimientoVista & Record<string, unknown>>(sql`
      select m.id::int as id, m.fecha::text as fecha, m.tipo::text as tipo, d.nombre as "depositoNombre",
        a.nombre as "articuloNombre", v.codigo as "varianteCodigo", m.cantidad_delta as "cantidadDelta", m.motivo
      from public.stock_movimientos m
      join public.depositos d on d.id = m.deposito_id
      join public.articulos a on a.id = m.articulo_id
      left join public.articulo_variantes v on v.id = m.variante_id
      order by m.fecha desc, m.id desc limit 50`));
  }

  async legajo(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<EntregasLegajoVista | null> {
    return this.enTransaccion(actor, async (tx) => {
      const [visible] = await tx.execute<{ visible: boolean }>(sql`
        select private.entrega_empleado_visible(${empleadoId}::bigint) as visible`);
      if (!visible?.visible) return null;
      const lineas = await this.lineasDe(tx, empleadoId);
      const devoluciones = await tx.execute<DevolucionVista & Record<string, unknown>>(sql`
        select dv.id::int as id, dv.entrega_linea_id::int as "lineaId", dv.fecha::text as fecha, dv.cantidad,
          dv.estado, d.nombre as "depositoNombre"
        from public.devoluciones dv
        join public.entrega_lineas l on l.id = dv.entrega_linea_id
        join public.entregas en on en.id = l.entrega_id
        left join public.depositos d on d.id = dv.deposito_id
        where en.empleado_id = ${empleadoId}::bigint
        order by dv.fecha desc, dv.id desc`);
      return {
        empleadoId,
        lineas,
        devoluciones,
        pendientes: lineas.filter((linea) => linea.requiereDevolucion && linea.pendiente > 0),
      };
    });
  }

  async pendientes(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly LineaEntregaVista[]> {
    const vista = await this.legajo(actor, empleadoId);
    return vista?.pendientes ?? [];
  }

  async opcionesEntrega(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<OpcionesEntrega | null> {
    return this.enTransaccion(actor, async (tx) => {
      const [empleado] = await tx.execute<{ nombres: string; apellido: string; fechaEgreso: string | null; visible: boolean }>(sql`
        select nombres, apellido, fecha_egreso::text as "fechaEgreso",
          private.entrega_empleado_visible(${empleadoId}::bigint) as visible
        from public.empleados where id = ${empleadoId}::bigint`);
      if (!empleado?.visible) return null;
      const depositos = await tx.execute<DepositoVista & Record<string, unknown>>(sql`
        select id::int as id, codigo, nombre, activo from public.depositos where activo order by nombre`);
      const articulos = await tx.execute<OpcionArticuloEntrega & Record<string, unknown>>(sql`
        select a.id::int as id, a.nombre, a.unidad_medida as "unidadMedida", a.seguimiento, a.requiere_devolucion as "requiereDevolucion",
          a.renovacion_meses as "renovacionMeses",
          coalesce((select jsonb_agg(jsonb_build_object('id', v.id::int, 'codigo', v.codigo) order by v.codigo)
            filter (where v.id is not null)
            from public.articulo_variantes v where v.articulo_id = a.id and v.activo), '[]'::jsonb) as variantes,
          coalesce((select jsonb_agg(jsonb_build_object('depositoId', ex.deposito_id::int, 'varianteId', ex.variante_id::int, 'cantidad', ex.cantidad))
            filter (where ex.deposito_id is not null)
            from public.existencias ex where ex.articulo_id = a.id), '[]'::jsonb) as saldos,
          (select l.proxima_renovacion_resultante::text from public.entrega_lineas l
            join public.entregas en on en.id = l.entrega_id
            where en.empleado_id = ${empleadoId}::bigint and l.articulo_id = a.id
              and l.proxima_renovacion_resultante is not null
            order by en.fecha desc, l.id desc limit 1) as "proximaRenovacionAnterior"
        from public.articulos a where a.activo order by a.nombre`);
      const equiposDisponibles = await tx.execute<{ id: number; articuloId: number; depositoId: number; codigoInterno: string; detalle: string }>(sql`
        select eq.id::int as id, eq.articulo_id::int as "articuloId", eq.deposito_id::int as "depositoId",
          eq.codigo_interno as "codigoInterno",
          trim(concat_ws(' · ', eq.marca, eq.modelo, eq.serie, eq.imei, eq.patente, eq.chasis)) as detalle
        from public.equipos eq
        where eq.estado = 'DISPONIBLE' and eq.activo
        order by eq.codigo_interno`);
      const documentos = await tx.execute<{ id: number; titulo: string }>(sql`
        select (elem->>'id')::int as id, elem->>'nombre' as titulo
         from jsonb_array_elements(coalesce(private.listar_documentos_legajo(${empleadoId}::bigint), '[]'::jsonb)) as elem
         where elem->>'borradoPendiente' is distinct from 'true'`);
      return {
        empleadoId,
        nombreCompleto: `${empleado.nombres} ${empleado.apellido}`,
        fechaEgreso: empleado.fechaEgreso,
        depositos,
        articulos,
        equiposDisponibles,
        documentos,
      };
    });
  }

  async renovaciones(actor: ContextoUsuario): Promise<readonly RenovacionVista[]> {
    return this.enTransaccion(actor, async (tx) => tx.execute<RenovacionVista & Record<string, unknown>>(sql`
      with hoy as (select (current_timestamp at time zone 'America/Argentina/Buenos_Aires')::date as valor),
      ultimas as (
        select distinct on (en.empleado_id, l.articulo_id)
          en.empleado_id, l.articulo_id, l.variante_id, en.fecha as ultima_fecha,
          l.proxima_renovacion_resultante as proxima
        from public.entrega_lineas l
        join public.entregas en on en.id = l.entrega_id
        where l.proxima_renovacion_resultante is not null
        order by en.empleado_id, l.articulo_id, en.fecha desc, l.id desc
      )
      select u.empleado_id::int as "empleadoId", e.legajo, trim(e.nombres || ' ' || e.apellido) as "nombreCompleto",
        (select un.nombre from public.empleado_unidad_negocio eu
          join public.unidades_negocio un on un.id = eu.unidad_negocio_id
          where eu.empleado_id = e.id and eu.vigente_desde <= (select valor from hoy)
            and (eu.vigente_hasta is null or eu.vigente_hasta >= (select valor from hoy))
          limit 1) as "unidadNombre",
        u.articulo_id::int as "articuloId", a.nombre as "articuloNombre", v.codigo as "varianteCodigo",
        u.ultima_fecha::text as "ultimaFecha", u.proxima::text as "proximaRenovacion",
        u.proxima < (select valor from hoy) as vencida
      from ultimas u
      join public.empleados e on e.id = u.empleado_id
      join public.articulos a on a.id = u.articulo_id
      left join public.articulo_variantes v on v.id = u.variante_id
      where e.fecha_egreso is null or e.fecha_egreso > (select valor from hoy)
      order by u.proxima, "nombreCompleto"`));
  }

  private async lineasDe(tx: Tx, empleadoId: EmpleadoId): Promise<LineaEntregaVista[]> {
    return tx.execute<LineaEntregaVista & Record<string, unknown>>(sql`
      select l.id::int as "lineaId", l.entrega_id::int as "entregaId", en.fecha::text as fecha,
        l.articulo_id::int as "articuloId", l.articulo_nombre as "articuloNombre",
        v.codigo as "varianteCodigo", l.unidad_medida as "unidadMedida", l.cantidad,
        coalesce((select sum(dv.cantidad) from public.devoluciones dv where dv.entrega_linea_id = l.id), 0)::integer as devuelto,
        (l.cantidad - coalesce((select sum(dv.cantidad) from public.devoluciones dv where dv.entrega_linea_id = l.id), 0))::integer as pendiente,
        l.requiere_devolucion as "requiereDevolucion", l.tipo, l.motivo,
        l.proxima_renovacion_resultante::text as "proximaRenovacion",
        eq.codigo_interno as "equipoCodigoInterno", d.nombre as "depositoNombre"
      from public.entrega_lineas l
      join public.entregas en on en.id = l.entrega_id
      join public.depositos d on d.id = l.deposito_id
      left join public.articulo_variantes v on v.id = l.variante_id
      left join public.equipos eq on eq.id = l.equipo_id
      where en.empleado_id = ${empleadoId}::bigint
      order by en.fecha desc, l.id desc`);
  }

  private async enTransaccion<T>(actor: ContextoUsuario, trabajo: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      return trabajo(tx as Tx);
    });
  }
}

type Tx = Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0];
