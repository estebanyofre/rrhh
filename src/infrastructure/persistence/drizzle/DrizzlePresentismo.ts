import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { ConfiguracionPresentismo } from "@/domain/liquidacion/Presentismo";
import type {
  DecisionPresentismo, IncidenciaPresentismo, PresentismoVista,
} from "@/application/liquidacion/GestionarPresentismo";
import type { IdDe } from "@/domain/shared/Ids";

/** UC-45/UC-46 · M4.2: configuración por categoría y decisión en el borrador. */
export class DrizzlePresentismo {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async configurar(actor: ContextoUsuario, datos: ConfiguracionPresentismo): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_presentismo(${datos.categoriaId}::bigint,
          ${datos.forma}::public.tipo_forma_concepto,
          ${datos.base}::public.tipo_base_concepto,
          ${datos.tasa === null ? null : datos.tasa / 1000}::numeric,
          ${datos.montoCentavos}::bigint, ${datos.vigenteDesde}::date,
          ${datos.efecto}::public.presentismo_efecto,
          ${datos.prorrateoPor}::public.presentismo_prorrateo,
          ${datos.criterio}::public.presentismo_criterio) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la configuración.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario): Promise<readonly PresentismoVista[]> {
    exigirPermiso(actor, "conceptos:administrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: PresentismoPlano[] | null }>(sql`
        select private.consultar_presentismos() as datos`);
      return (fila?.datos ?? []).map((p) => ({
        id: Number(p.id), categoriaId: Number(p.categoriaId),
        categoriaNombre: String(p.categoriaNombre),
        modalidad: p.modalidad === "HORARIA" ? "HORARIA" : "MENSUAL",
        forma: p.forma === "FIJO" ? "FIJO" : "PORCENTAJE",
        base: p.base === "BRUTO_SIN_FALTAS" ? "BRUTO_SIN_FALTAS" : "SALARIO_BASICO",
        tasa: p.tasa === null ? null : Math.round(Number(p.tasa) * 1000),
        montoCentavos: p.montoCentavos === null ? null : Number(p.montoCentavos),
        efecto: p.efecto === "PRORRATEO" ? "PRORRATEO" : "PERDIDA_TOTAL",
        prorrateoPor: p.prorrateoPor === "HORAS" ? "HORAS" : "DIAS",
        criterio: p.criterio === "CONFIRMADO" ? "CONFIRMADO" : "ANTERIOR",
        vigenteDesde: String(p.vigenteDesde),
        vigenteHasta: p.vigenteHasta === null ? null : String(p.vigenteHasta),
        activo: Boolean(p.activo),
      }));
    });
  }

  async decidir(
    actor: ContextoUsuario,
    datos: {
      planillaId: IdDe<"Planilla">; empleadoId: number;
      accion: DecisionPresentismo; motivo: string | null;
    },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.decidir_presentismo(${datos.planillaId}::bigint,
          ${datos.empleadoId}::bigint, ${datos.accion}, ${datos.motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la decisión.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  /** TK-67: registra una tardanza o salida anticipada (confirmada o no). */
  async registrar(actor: ContextoUsuario, datos: IncidenciaPresentismo): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_incidencia_presentismo(${datos.empleadoId}::bigint,
          ${datos.fecha}::date, ${datos.tipo}::public.presentismo_incidencia_tipo,
          ${datos.minutos}::integer, ${datos.estado}::public.presentismo_incidencia_estado,
          ${datos.motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado del registro de la incidencia.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }
}

interface PresentismoPlano {
  id: number;
  categoriaId: number;
  categoriaNombre: string;
  modalidad: string;
  forma: string;
  base: string;
  tasa: number | null;
  montoCentavos: number | null;
  efecto?: string | null;
  prorrateoPor?: string | null;
  criterio?: string | null;
  vigenteDesde: string;
  vigenteHasta: string | null;
  activo: boolean;
}
