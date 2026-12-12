import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { ConceptoVista } from "@/application/liquidacion/GestionarConceptos";
import type { DatosNuevoConcepto, DatosVigenciaConcepto } from "@/application/liquidacion/GestionarConceptosM41";
import type { IdDe } from "@/domain/shared/Ids";

/** UC-28: conceptos con su historial de tasas y carga de tasas vigentes. */
export class DrizzleConceptos {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultar(actor: ContextoUsuario): Promise<readonly ConceptoVista[]> {
    exigirPermiso(actor, "conceptos:administrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: ConceptoPlano[] | null }>(sql`
        select private.consultar_conceptos() as datos
      `);
      return (fila?.datos ?? []).map(mapearConcepto);
    });
  }

  async cargar(actor: ContextoUsuario, concepto: IdDe<"Concepto">, tasa: number, vigenteDesde: string): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.cargar_tasa_concepto(${concepto}::bigint, (${tasa}::numeric / 1000), ${vigenteDesde}::date) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de la tasa.");
      if (fila.error) throw new DomainError(fila.error);
      return this.ultimoDiaPagado(tx, concepto);
    });
  }

  /** UC-28 · M4.1 (RN-LIQ-33/34): alta del concepto con su primera vigencia. */
  async crear(actor: ContextoUsuario, datos: DatosNuevoConcepto): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_concepto(${datos.empresaId}::bigint, ${datos.codigo}, ${datos.nombre},
          ${datos.tipo}::public.tipo_concepto, ${datos.alcance}::public.tipo_alcance_concepto,
          ${datos.orden}::smallint,
          ${datos.vigencia.etapa}::public.tipo_etapa_concepto,
          ${datos.vigencia.base}::public.tipo_base_concepto,
          ${datos.vigencia.forma}::public.tipo_forma_concepto,
          ${datos.vigencia.tasa === null ? null : datos.vigencia.tasa / 1000}::numeric,
          ${datos.vigencia.montoCentavos}::bigint, ${datos.vigencia.vigenteDesde}::date) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado del alta del concepto.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  /** UC-28: la empresa única donde se administra el catálogo. */
  async empresaUnica(actor: ContextoUsuario): Promise<number | null> {
    exigirPermiso(actor, "conceptos:administrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ id: number | null }>(sql`
        select id from public.empresas order by id limit 1`);
      return fila?.id == null ? null : Number(fila.id);
    });
  }

  /** UC-28 · M4.1 (RN-LIQ-34): nueva vigencia con etapa/base/forma. */
  async cargarVigencia(
    actor: ContextoUsuario, concepto: IdDe<"Concepto">, vigencia: DatosVigenciaConcepto,
  ): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.cargar_vigencia_concepto(${concepto}::bigint,
          ${vigencia.etapa}::public.tipo_etapa_concepto,
          ${vigencia.base}::public.tipo_base_concepto,
          ${vigencia.forma}::public.tipo_forma_concepto,
          ${vigencia.tasa === null ? null : vigencia.tasa / 1000}::numeric,
          ${vigencia.montoCentavos}::bigint, ${vigencia.vigenteDesde}::date) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de la vigencia.");
      if (fila.error) throw new DomainError(fila.error);
      return this.ultimoDiaPagado(tx, concepto);
    });
  }

  /** UC-28 · M4.1 (RN-LIQ-33): asigna por empleado o por categoría. */
  async asignar(
    actor: ContextoUsuario, datos: {
      conceptoId: IdDe<"Concepto">; empleadoId: number | null; categoriaId: number | null;
      vigenteDesde: string; vigenteHasta: string | null;
    },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.asignar_concepto(${datos.conceptoId}::bigint,
          ${datos.empleadoId}::bigint, ${datos.categoriaId}::bigint,
          ${datos.vigenteDesde}::date, ${datos.vigenteHasta}::date) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la asignación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  private async ultimoDiaPagado(
    tx: Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0],
    concepto: IdDe<"Concepto">,
  ): Promise<string | null> {
    const [periodo] = await tx.execute<{ ultimo: string | null }>(sql`
      select private.ultimo_dia_periodo_pagado('CONCEPTO', ${concepto}::bigint)::text as ultimo
    `);
    return periodo?.ultimo ?? null;
  }
}

interface ConceptoPlano {
  id: number; codigo: string; nombre: string;
  tipo: "APORTE" | "CONTRIBUCION" | "BONIFICACION" | "DESCUENTO";
  alcance: "EMPLEADO" | "CATEGORIA"; orden: number; activo: boolean;
  valores: {
    id: number; tasa: number; etapa: string | null; base: string | null; forma: string | null;
    montoCentavos: number | null; ordenAplicacion: number | null;
    vigenteDesde: string; vigenteHasta: string | null;
  }[] | null;
  asignaciones: {
    id: number; empleadoId: number | null; categoriaId: number | null;
    empleadoNombre: string | null; categoriaNombre: string | null;
    vigenteDesde: string; vigenteHasta: string | null;
  }[] | null;
}

function mapearConcepto(c: ConceptoPlano): ConceptoVista {
  return {
    id: Number(c.id), codigo: String(c.codigo), nombre: String(c.nombre),
    tipo: c.tipo === "CONTRIBUCION" ? "CONTRIBUCION" : c.tipo === "BONIFICACION"
      ? "BONIFICACION" : c.tipo === "DESCUENTO" ? "DESCUENTO" : "APORTE",
    alcance: c.alcance === "EMPLEADO" ? "EMPLEADO" : "CATEGORIA",
    orden: Number(c.orden), activo: Boolean(c.activo),
    valores: (c.valores ?? []).map((v) => ({
      id: Number(v.id), tasa: Math.round(Number(v.tasa) * 1000),
      etapa: v.etapa === "NETO" ? "NETO" : v.etapa === "BRUTO" ? "BRUTO" : null,
      base: v.base === "BRUTO_SIN_FALTAS" ? "BRUTO_SIN_FALTAS"
        : v.base === "BRUTO_CON_FALTAS" ? "BRUTO_CON_FALTAS"
        : v.base === "SALARIO_BASICO" ? "SALARIO_BASICO" : null,
      forma: v.forma === "FIJO" ? "FIJO" : v.forma === "PORCENTAJE" ? "PORCENTAJE" : null,
      montoCentavos: v.montoCentavos === null ? null : Number(v.montoCentavos),
      ordenAplicacion: v.ordenAplicacion === null ? null : Number(v.ordenAplicacion),
      vigenteDesde: String(v.vigenteDesde),
      vigenteHasta: v.vigenteHasta ? String(v.vigenteHasta) : null,
    })),
    asignaciones: (c.asignaciones ?? []).map((a) => ({
      id: Number(a.id), empleadoId: a.empleadoId === null ? null : Number(a.empleadoId),
      categoriaId: a.categoriaId === null ? null : Number(a.categoriaId),
      empleadoNombre: a.empleadoNombre === null ? null : String(a.empleadoNombre),
      categoriaNombre: a.categoriaNombre === null ? null : String(a.categoriaNombre),
      vigenteDesde: String(a.vigenteDesde),
      vigenteHasta: a.vigenteHasta ? String(a.vigenteHasta) : null,
    })),
  };
}
