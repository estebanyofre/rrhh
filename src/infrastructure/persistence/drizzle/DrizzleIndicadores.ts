import { sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { BloqueIndicador, BloqueIndicadoresVista, FiltrosIndicadores, OpcionesIndicadores, ValorIndicador } from "@/application/indicadores/ConsultarIndicadores";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { filtrosPeriodoAnterior } from "@/application/indicadores/FiltrosIndicadores";

const limite = (campo: SQL, valor: number | null) => valor === null ? sql`true` : sql`${campo} = ${valor}::bigint`;

export class DrizzleIndicadores {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  consultar(actor: ContextoUsuario, f: FiltrosIndicadores, soloBloque?: BloqueIndicador) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: OpcionesIndicadores | null }>(sql`select private.opciones_indicadores() as datos`);
      const opciones = fila?.datos;
      if (!opciones) throw new DomainError("AUT-SIN-PERMISO");
      const unidad = (id: number) => opciones.unidades.find((u) => u.id === id)?.nombre ?? `Unidad ${id}`;
      const ejecutar = async (id: BloqueIndicador, consulta: SQL): Promise<BloqueIndicadoresVista> => {
        const filas = await tx.execute<{ corte: string; grupo: string; valores: (number | null)[]; protegido?: boolean }>(consulta);
        const seleccionar = (corte: string) => filas.filter((fila) => fila.corte === corte).map(({ grupo, valores, protegido }) => ({
          grupo: corte === "unidad" ? unidad(Number(grupo)) : grupo, valores, protegido,
        }));
        return {
          id, resumen: seleccionar("total")[0] ?? { grupo: "Total", valores: [] },
          tendencia: seleccionar("tiempo"), unidades: seleccionar("unidad"),
          ...(id === "sueldos" ? { categorias: seleccionar("categoria").map((fila) => ({
            ...fila, grupo: opciones.categorias.find((c) => c.id === Number(fila.grupo))?.nombre ?? "Sin categoría",
          })) } : {}),
        };
      };
      const comparar = async (id: BloqueIndicador, consulta: (filtros: FiltrosIndicadores) => SQL): Promise<BloqueIndicadoresVista> => {
        const actual = await ejecutar(id, consulta(f));
        const anterior = await ejecutar(id, consulta(filtrosPeriodoAnterior(f)));
        const porTiempo = new Map<string, ValorIndicador>(
          [...anterior.tendencia, ...actual.tendencia].map((fila) => [fila.grupo, fila]),
        );
        return { ...actual, anterior: anterior.resumen, tendencia: [...porTiempo.values()] };
      };
      const bloques: BloqueIndicadoresVista[] = [];
      const incluye = (bloque: BloqueIndicador) => (!soloBloque || soloBloque === bloque) && actor.permisos.has(`reportes:${bloque}`);
      if (incluye("sueldos")) bloques.push(await comparar("sueldos", (filtro) => sql`
        select * from private.sueldos_indicadores(${filtro.desde}::date, ${filtro.hastaExclusivo}::date,
          ${filtro.unidad}::bigint, ${filtro.categoria}::bigint, ${filtro.formaPago}::bigint)
      `));
      if (incluye("disciplina")) {
        const bloque = await comparar("disciplina", disciplina);
        const [riesgo] = await tx.execute<{ datos: NonNullable<BloqueIndicadoresVista["riesgo"]>; indice: number | null; vigentes: number }>(sql`
          with ${riesgoActual(f, opciones.umbralRiesgo)}
          select coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre,
                   'unidad', unidad, 'sanciones', sanciones) order by sanciones desc, nombre, id) from riesgo), '[]') as datos,
            round((select coalesce(sum(peso), 0)::numeric from vigentes) / nullif((select count(distinct id) from activos), 0), 2)::float8 as indice,
            (select count(*)::integer from vigentes) as vigentes
        `);
        bloque.riesgo = (riesgo?.datos ?? []).map((fila) => ({ ...fila, unidad: unidad(Number(fila.unidad)) }));
        bloque.resumen.valores.push(riesgo?.indice ?? null, riesgo?.vigentes ?? 0, bloque.riesgo.length);
        bloques.push(bloque);
      }
      if (incluye("vacaciones")) bloques.push(await comparar("vacaciones", vacaciones));
      return { opciones, bloques };
    });
  }
}

const intervalo = (campo: SQL, f: FiltrosIndicadores) =>
  sql`${campo} >= ${f.desde}::date AND ${campo} < ${f.hastaExclusivo}::date`;

function disciplina(f: FiltrosIndicadores) {
  return sql`
    WITH faltas AS (
      SELECT mes, unidad_negocio_id AS unidad, sum(faltas) AS faltas, sum(dias) AS dias, sum(justificadas) AS justificadas
      FROM public.v_kpi_faltas WHERE ${intervalo(sql`mes`, f)}
        AND ${limite(sql`unidad_negocio_id`, f.unidad)} AND ${limite(sql`tipo_falta_id`, f.tipo)}
      GROUP BY 1, 2
    ), esperados AS (
      SELECT mes, unidad_negocio_id AS unidad, sum(dias) AS esperados
      FROM public.v_dias_esperados WHERE ${intervalo(sql`mes`, f)} AND ${limite(sql`unidad_negocio_id`, f.unidad)}
      GROUP BY 1, 2
    ), sanciones AS (
      SELECT mes, unidad_negocio_id AS unidad, sum(sanciones) AS sanciones
      FROM public.v_kpi_sanciones WHERE ${intervalo(sql`mes`, f)}
        AND ${limite(sql`unidad_negocio_id`, f.unidad)} AND ${limite(sql`nivel_sancion_id`, f.nivel)}
      GROUP BY 1, 2
    ), datos AS (
      SELECT mes, unidad, faltas, dias, justificadas, esperados, sanciones FROM faltas
      FULL JOIN esperados USING (mes, unidad) FULL JOIN sanciones USING (mes, unidad)
    )
    SELECT CASE WHEN grouping(mes) = 0 THEN 'tiempo' WHEN grouping(unidad) = 0 THEN 'unidad' ELSE 'total' END AS corte,
      coalesce(to_char(mes, 'YYYY-MM'), unidad::text, 'Total') AS grupo,
      jsonb_build_array(round(100.0 * coalesce(sum(dias), 0) / nullif(sum(esperados), 0), 2),
        coalesce(sum(faltas), 0), coalesce(sum(dias), 0),
        round(100.0 * sum(justificadas) / nullif(sum(faltas), 0), 2), coalesce(sum(sanciones), 0)) AS valores
    FROM datos GROUP BY GROUPING SETS ((), (mes), (unidad)) ORDER BY corte, grupo
  `;
}

function riesgoActual(f: FiltrosIndicadores, umbral: number) {
  return sql`
    hoy AS (SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS fecha),
    vigentes AS (
      SELECT s.empleado_id, eu.unidad_negocio_id AS unidad, n.peso_riesgo AS peso
      FROM public.sanciones s JOIN public.niveles_sancion n ON n.id = s.nivel_sancion_id
      JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = s.empleado_id
        AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> s.fecha_aplicacion
      CROSS JOIN hoy
      WHERE s.estado = 'VIGENTE' AND s.vencimiento_en >= hoy.fecha AND s.fecha_aplicacion <= hoy.fecha
        AND private.puede_leer_indicador('reportes:disciplina', eu.unidad_negocio_id)
        AND ${limite(sql`eu.unidad_negocio_id`, f.unidad)} AND ${limite(sql`s.nivel_sancion_id`, f.nivel)}
    ), activos AS (
      SELECT e.id FROM public.empleados e JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
      CROSS JOIN hoy
      WHERE e.fecha_ingreso <= hoy.fecha AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= hoy.fecha)
        AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> hoy.fecha
        AND private.puede_leer_indicador('reportes:disciplina', eu.unidad_negocio_id)
        AND ${limite(sql`eu.unidad_negocio_id`, f.unidad)}
    ), riesgo AS (
      SELECT e.id, concat_ws(' ', e.nombres, e.apellido) AS nombre, v.unidad, count(*) AS sanciones
      FROM vigentes v JOIN public.empleados e ON e.id = v.empleado_id
      GROUP BY e.id, e.nombres, e.apellido, v.unidad HAVING count(*) >= ${umbral}
    )
  `;
}

function vacaciones(f: FiltrosIndicadores) {
  return sql`
    WITH hoy AS (SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS fecha),
    saldos AS (
      SELECT s.anio_periodo AS anio, s.unidad_negocio_id AS unidad, sum(s.pendientes) AS pendientes
      FROM public.v_kpi_vacaciones s
      WHERE s.anio_periodo BETWEEN extract(year FROM ${f.desde}::date) AND extract(year FROM (${f.hastaExclusivo}::date - 1))
        AND ${limite(sql`s.unidad_negocio_id`, f.unidad)}
      GROUP BY 1, 2
    ), solicitudes AS (
      SELECT s.anio_periodo AS anio, eu.unidad_negocio_id AS unidad,
        sum(least(s.fecha_hasta, hoy.fecha + 89) - greatest(s.fecha_desde, hoy.fecha) + 1)
          FILTER (WHERE s.estado = 'APROBADA' AND s.fecha_hasta >= hoy.fecha AND s.fecha_desde <= hoy.fecha + 89) AS programados,
        count(*) FILTER (WHERE s.estado = 'SOLICITADA') AS por_aprobar
      FROM public.solicitudes_vacaciones s CROSS JOIN hoy
      JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = s.empleado_id
        AND daterange(eu.vigente_desde, eu.vigente_hasta, '[]') @> CASE WHEN s.estado = 'APROBADA' THEN s.fecha_desde ELSE hoy.fecha END
      WHERE s.anio_periodo BETWEEN extract(year FROM ${f.desde}::date) AND extract(year FROM (${f.hastaExclusivo}::date - 1))
        AND private.puede_leer_indicador('reportes:vacaciones', eu.unidad_negocio_id) AND ${limite(sql`eu.unidad_negocio_id`, f.unidad)}
        AND s.estado IN ('APROBADA', 'SOLICITADA')
      GROUP BY 1, 2
    ), datos AS (
      SELECT anio, unidad, pendientes, programados, por_aprobar FROM saldos FULL JOIN solicitudes USING (anio, unidad)
    )
    SELECT CASE WHEN grouping(anio) = 0 THEN 'tiempo' WHEN grouping(unidad) = 0 THEN 'unidad' ELSE 'total' END AS corte,
      coalesce(anio::text, unidad::text, 'Total') AS grupo,
      jsonb_build_array(coalesce(sum(pendientes), 0), coalesce(sum(programados), 0), coalesce(sum(por_aprobar), 0)) AS valores
    FROM datos GROUP BY GROUPING SETS ((), (anio), (unidad)) ORDER BY corte, grupo
  `;
}
