import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DatosInicio, IndicadoresInicio } from "@/application/indicadores/InicioVista";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export class DrizzleInicio {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  legajosPagoIncompleto(actor: ContextoUsuario) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ ids: number[] | null }>(sql`
        select private.datos_inicio(
          date_trunc('month', statement_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date
        )->'pagoIncompleto' as ids
      `);
      return fila?.ids ?? [];
    });
  }

  consultar(actor: ContextoUsuario, mes: string, unidad: number | null) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const inicio = `${mes}-01`;
      const [fila] = await tx.execute<{ datos: DatosInicio | null }>(sql`
        select private.datos_inicio(${inicio}::date, ${unidad}::bigint) as datos
      `);
      const datos = fila?.datos;
      if (!datos) return null;

      const [indicadores] = await tx.execute<{ datos: IndicadoresInicio }>(sql`
        with filtro as (select ${inicio}::date as mes, ${unidad}::bigint as unidad, ${datos.umbral ?? 3}::integer as umbral),
        meses as (
          select x::date as mes from filtro f cross join lateral
            generate_series(f.mes::timestamp - interval '11 months', f.mes::timestamp, interval '1 month') x
        ), sueldos as (
          select make_date(s.anio, s.mes, 1) as mes, s.unidad_negocio_id,
            sum(s.empleados) as empleados, sum(s.costo_laboral) as costo
          from public.v_kpi_sueldos s cross join filtro f
          where (f.unidad is null or s.unidad_negocio_id = f.unidad)
            and make_date(s.anio, s.mes, 1) between f.mes - interval '11 months' and f.mes
          group by 1, 2
        ), faltas as (
          select v.mes, sum(v.dias) as dias
          from public.v_kpi_faltas v cross join filtro f
          where (f.unidad is null or v.unidad_negocio_id = f.unidad) and v.mes between f.mes - interval '11 months' and f.mes
          group by v.mes
        ), esperados as (
          select v.mes, sum(v.dias) as dias
          from public.v_dias_esperados v cross join filtro f
          where (f.unidad is null or v.unidad_negocio_id = f.unidad) and v.mes between f.mes - interval '11 months' and f.mes
          group by v.mes
        ), serie as (
          select m.mes,
            (select case when sum(s.empleados) >= f.umbral then sum(s.costo) end from sueldos s where s.mes = m.mes) as costo,
            round(100.0 * coalesce(a.dias, 0) / nullif(e.dias, 0), 2) as ausentismo
          from meses m cross join filtro f left join faltas a on a.mes = m.mes left join esperados e on e.mes = m.mes
        )
        select jsonb_build_object(
          'serie', (select jsonb_agg(to_jsonb(s) order by s.mes) from serie s),
          'masa', coalesce((select jsonb_agg(jsonb_build_object('id', s.unidad_negocio_id,
            'costo', case when s.empleados >= f.umbral then s.costo end) order by s.unidad_negocio_id)
            from sueldos s cross join filtro f where s.mes = f.mes), '[]'::jsonb)
        ) as datos
      `);
      return { ...datos, indicadores: indicadores?.datos ?? { serie: [], masa: [] } };
    });
  }
}
