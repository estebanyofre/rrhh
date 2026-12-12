import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ReciboVista } from "@/application/liquidacion/ConsultarMisRecibos";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export class DrizzleMisRecibos {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  consultar(actor: ContextoUsuario) {
    return this.buscar(actor);
  }

  /** UC-38: una línea propia pagada; cualquier otra devuelve null (la ruta responde 404). */
  obtener(actor: ContextoUsuario, lineaId: number) {
    return this.buscar(actor, lineaId);
  }

  private buscar(actor: ContextoUsuario): Promise<ReciboVista[]>;
  private buscar(actor: ContextoUsuario, lineaId: number): Promise<ReciboVista | null>;
  private async buscar(actor: ContextoUsuario, lineaId?: number): Promise<ReciboVista[] | ReciboVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ recibos: ReciboVista[] }>(sql`
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', l.id, 'anio', pe.anio, 'mes', pe.mes, 'pagadaEn', p.pagada_en,
          'empleado', l.nombre_completo, 'legajo', l.legajo, 'categoria', l.categoria_nombre,
          'bruta', l.remuneracion_bruta, 'faltas', l.descuento_faltas, 'aportes', l.total_aportes,
          'ajustes', l.total_ajustes, 'netoRd', l.neto_relacion_dependencia, 'monotributo', l.monto_monotributo,
          'neto', l.neto_pagar, 'conceptos', (
            select coalesce(jsonb_agg(jsonb_build_object(
              'id', d.id, 'tipo', d.tipo, 'descripcion', d.descripcion, 'importe', d.importe,
              'etapa', d.etapa, 'forma', d.forma
            ) order by d.orden, d.id), '[]'::jsonb)
            from public.lineas_conceptos d where d.linea_planilla_id = l.id and d.tipo <> 'CONTRIBUCION'
          )
        ) order by pe.anio desc, pe.mes desc), '[]'::jsonb) as recibos
        from private.mis_lineas_pagadas() propia
        join public.lineas_planilla l on l.id = propia.linea_id
        join public.planillas p on p.id = l.planilla_id
        join public.periodos_liquidacion pe on pe.id = p.periodo_id
        where ${lineaId === undefined ? sql`true` : sql`l.id = ${lineaId}::bigint`}
      `);
      return lineaId === undefined ? (fila?.recibos ?? []) : (fila?.recibos[0] ?? null);
    });
  }
}
