import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import type {
  ConfiguracionHorasExtraCategoria,
  HorasExtraCategoriaVista,
  RegistroHorasExtraCategoria,
} from "@/application/liquidacion/GestionarHorasExtraCategoria";

/**
 * TK-67: persistencia de la configuración de horas extra por categoría.
 * Contrato de consumo: `consultarHistorial` devuelve el historial completo
 * de una categoría; quien calcula elige la vigente con
 * `configuracionHorasExtraVigenteEn` (dominio) sobre esa lista, o pide
 * `private.hora_extra_categoria_vigente(categoria, fecha)` en SQL.
 */
export class DrizzleHorasExtraCategoria implements RegistroHorasExtraCategoria {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: ConfiguracionHorasExtraCategoria): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_hora_extra_categoria(${datos.categoriaId}::bigint,
          ${datos.alcance}::public.horas_extra_alcance,
          ${datos.umbralMinutos}::integer,
          ${datos.divisorHoras}::integer, ${datos.vigenteDesde}::date, ${datos.motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la configuración de horas extra.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultarHistorial(
    actor: ContextoUsuario,
    categoriaId: IdDe<"Categoria">,
  ): Promise<readonly HorasExtraCategoriaVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: HorasExtraPlano[] | null }>(sql`
        select private.consultar_horas_extra_categoria(${categoriaId}::bigint) as datos`);
      return (fila?.datos ?? []).map((h) => ({
        id: Number(h.id),
        categoriaId: categoriaId,
        modalidadCategoria: h.modalidadCategoria === "HORARIA" ? "HORARIA" : "MENSUAL",
        alcance: h.alcance === "MENSUAL" ? "MENSUAL" : "DIARIO",
        umbralMinutos: Number(h.umbralMinutos),
        divisorHoras: h.divisorHoras === null ? null : Number(h.divisorHoras),
        vigenteDesde: String(h.vigenteDesde),
        vigenteHasta: h.vigenteHasta === null ? null : String(h.vigenteHasta),
        motivo: h.motivo,
        activo: Boolean(h.activo),
      }));
    });
  }
}

interface HorasExtraPlano {
  id: number;
  modalidadCategoria: string;
  alcance: string;
  umbralMinutos: number;
  divisorHoras: number | null;
  vigenteDesde: string;
  vigenteHasta: string | null;
  motivo: string | null;
  activo: boolean;
}
