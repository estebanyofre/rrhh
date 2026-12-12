import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { HorarioLegajoVista, VigenciaHorarioVista } from "@/application/personal/ConsultarHorario";
import type { DatosHorarioLegajo } from "@/application/personal/PrevisualizarJornadas";
import type { ExcepcionHorario, ReglaMensual, ReglaSemanal, VigenciaHorario } from "@/domain/personal/Horario";
import type { EmpleadoId } from "@/domain/shared/Ids";

type FilaVigencia = {
  id: string;
  vigenteDesde: string;
  vigenteHasta: string | null;
  semanasCiclo: number;
  motivo: string | null;
};

type FilaRegla = {
  id: string;
  horarioId: string;
  tipo: "SEMANAL" | "MENSUAL";
  diaSemana: number;
  semanaCiclo: number | null;
  ocurrencia: number | null;
  tramos: Array<{ desde: number; hasta: number }>;
};

type FilaExcepcion = {
  id: string;
  horarioId: string;
  fecha: string;
  sinJornada: boolean;
  tramos: Array<{ desde: number; hasta: number }>;
};

/** Vigencia cargada de la base: la de dominio más su identificador. */
type VigenciaCargada = VigenciaHorario & VigenciaHorarioVista;

/**
 * Lectura del horario del legajo (UC-41). RLS recorta por alcance: quien no
 * puede leer el legajo no ve filas y la consulta devuelve nulo.
 */
export class DrizzleLectorHorarios {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultar(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<HorarioLegajoVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [empleado] = await tx.execute<{ legajo: string; nombres: string; apellido: string }>(sql`
        select legajo, nombres, apellido from public.empleados where id = ${empleadoId}::bigint`);
      if (!empleado) return null;
      return {
        empleadoId,
        legajo: empleado.legajo,
        nombreCompleto: `${empleado.nombres} ${empleado.apellido}`,
        vigencias: await this.cargarVigencias(tx, empleadoId),
      };
    });
  }

  async datosParaCalcular(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<DatosHorarioLegajo | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [empleado] = await tx.execute<{ fechaIngreso: string; fechaEgreso: string | null }>(sql`
        select fecha_ingreso::text as "fechaIngreso", fecha_egreso::text as "fechaEgreso"
        from public.empleados where id = ${empleadoId}::bigint`);
      if (!empleado) return null;
      return {
        fechaIngreso: empleado.fechaIngreso,
        fechaEgreso: empleado.fechaEgreso,
        horarios: await this.cargarVigencias(tx, empleadoId),
      };
    });
  }

  private async cargarVigencias(
    tx: Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0],
    empleadoId: EmpleadoId,
  ): Promise<VigenciaCargada[]> {
    const vigencias = await tx.execute<FilaVigencia>(sql`
      select id::text as "id", vigente_desde::text as "vigenteDesde", vigente_hasta::text as "vigenteHasta",
        semanas_ciclo as "semanasCiclo", motivo
      from public.empleado_horarios
      where empleado_id = ${empleadoId}::bigint
      order by vigente_desde desc`);
    const reglas = await tx.execute<FilaRegla>(sql`
      select r.id::text as "id", r.horario_id::text as "horarioId", r.tipo,
        r.dia_semana as "diaSemana", r.semana_ciclo as "semanaCiclo", r.ocurrencia,
        coalesce(jsonb_agg(jsonb_build_object('desde', t.minuto_desde, 'hasta', t.minuto_hasta) order by t.minuto_desde)
          filter (where t.id is not null), '[]'::jsonb) as tramos
      from public.empleado_horario_reglas r
      left join public.empleado_horario_tramos t on t.regla_id = r.id
      where r.horario_id in (select id from public.empleado_horarios where empleado_id = ${empleadoId}::bigint)
      group by r.id, r.horario_id, r.tipo, r.dia_semana, r.semana_ciclo, r.ocurrencia`);
    const excepciones = await tx.execute<FilaExcepcion>(sql`
      select x.id::text as "id", x.horario_id::text as "horarioId", x.fecha::text as "fecha",
        x.sin_jornada as "sinJornada",
        coalesce(jsonb_agg(jsonb_build_object('desde', t.minuto_desde, 'hasta', t.minuto_hasta) order by t.minuto_desde)
          filter (where t.id is not null), '[]'::jsonb) as tramos
      from public.empleado_horario_excepciones x
      left join public.empleado_horario_tramos t on t.excepcion_id = x.id
      where x.horario_id in (select id from public.empleado_horarios where empleado_id = ${empleadoId}::bigint)
      group by x.id, x.horario_id, x.fecha, x.sin_jornada`);

    return vigencias.map((vigencia) => ({
      id: Number(vigencia.id),
      vigenteDesde: vigencia.vigenteDesde,
      vigenteHasta: vigencia.vigenteHasta,
      semanasCiclo: vigencia.semanasCiclo,
      motivo: vigencia.motivo,
      reglasSemanales: reglas
        .filter((regla): regla is FilaRegla & { tipo: "SEMANAL" } => regla.horarioId === vigencia.id && regla.tipo === "SEMANAL")
        .map((regla): ReglaSemanal => ({
          diaSemana: regla.diaSemana,
          semanaCiclo: regla.semanaCiclo ?? 1,
          tramos: regla.tramos,
        })),
      reglasMensuales: reglas
        .filter((regla): regla is FilaRegla & { tipo: "MENSUAL" } => regla.horarioId === vigencia.id && regla.tipo === "MENSUAL")
        .map((regla): ReglaMensual => ({
          diaSemana: regla.diaSemana,
          ocurrencia: regla.ocurrencia ?? 1,
          tramos: regla.tramos,
        })),
      excepciones: excepciones
        .filter((excepcion) => excepcion.horarioId === vigencia.id)
        .map((excepcion): ExcepcionHorario => ({
          fecha: excepcion.fecha,
          sinJornada: excepcion.sinJornada,
          tramos: excepcion.tramos,
        })),
    }));
  }
}
