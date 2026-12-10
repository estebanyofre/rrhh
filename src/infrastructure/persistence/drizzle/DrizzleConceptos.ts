import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { ConceptoVista } from "@/application/liquidacion/GestionarConceptos";
import type { IdDe } from "@/domain/shared/Ids";

/** UC-28: conceptos con su historial de tasas y carga de tasas vigentes. */
export class DrizzleConceptos {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultar(actor: ContextoUsuario): Promise<readonly ConceptoVista[]> {
    exigirPermiso(actor, "conceptos:administrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ datos: ConceptoVista[] | null }>(sql`
        select private.consultar_conceptos() as datos
      `);
      return (fila?.datos ?? []).map((c) => ({
        id: Number(c.id), codigo: String(c.codigo), nombre: String(c.nombre),
        tipo: c.tipo === "CONTRIBUCION" ? "CONTRIBUCION" : "APORTE",
        orden: Number(c.orden), activo: Boolean(c.activo),
        valores: (c.valores ?? []).map((v) => ({
          id: Number(v.id), tasa: Math.round(Number(v.tasa) * 1000),
          vigenteDesde: String(v.vigenteDesde),
          vigenteHasta: v.vigenteHasta ? String(v.vigenteHasta) : null,
        })),
      }));
    });
  }

  async cargar(actor: ContextoUsuario, concepto: IdDe<"Concepto">, tasa: number, vigenteDesde: string): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.cargar_tasa_concepto(${concepto}::bigint, (${tasa}::numeric / 1000), ${vigenteDesde}::date) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de la tasa.");
      if (fila.error) throw new DomainError(fila.error);
      const [periodo] = await tx.execute<{ ultimo: string | null }>(sql`
        select private.ultimo_dia_periodo_pagado('CONCEPTO', ${concepto}::bigint)::text as ultimo
      `);
      return periodo?.ultimo ?? null;
    });
  }
}
