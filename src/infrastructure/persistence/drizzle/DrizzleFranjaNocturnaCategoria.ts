import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import type {
  ConfiguracionFranjaNocturnaCategoria,
  FranjaNocturnaCategoriaVista,
  RegistroFranjaNocturnaCategoria,
} from "@/application/liquidacion/GestionarFranjaNocturnaCategoria";

/**
 * TK-68 · UC-77 · RN-LIQ-49: persistencia de la franja nocturna por
 * categoría. Contrato de consumo: `consultarHistorial` devuelve el historial
 * completo de una categoría; quien calcula elige la vigente con
 * `configuracionFranjaNocturnaVigenteEn` (dominio) sobre esa lista, o pide
 * `private.franja_nocturna_categoria_vigente(categoria, fecha)` en SQL. Sin
 * fila vigente rige la franja legal (21:00–06:00) de `FRANJA_NOCTURNA_LEGAL`.
 */
export class DrizzleFranjaNocturnaCategoria implements RegistroFranjaNocturnaCategoria {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: ConfiguracionFranjaNocturnaCategoria): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_franja_nocturna_categoria(${datos.categoriaId}::bigint,
          ${datos.desdeMinutos}::integer, ${datos.hastaMinutos}::integer,
          ${datos.vigenteDesde}::date, ${datos.motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la configuración de franja nocturna.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultarHistorial(
    actor: ContextoUsuario,
    categoriaId: IdDe<"Categoria">,
  ): Promise<readonly FranjaNocturnaCategoriaVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: FranjaNocturnaPlano[] | null }>(sql`
        select private.consultar_franja_nocturna_categoria(${categoriaId}::bigint) as datos`);
      return (fila?.datos ?? []).map((h) => ({
        id: Number(h.id),
        categoriaId: categoriaId,
        desdeMinutos: Number(h.desdeMinutos),
        hastaMinutos: Number(h.hastaMinutos),
        vigenteDesde: String(h.vigenteDesde),
        vigenteHasta: h.vigenteHasta === null ? null : String(h.vigenteHasta),
        motivo: h.motivo,
        activo: Boolean(h.activo),
      }));
    });
  }
}

interface FranjaNocturnaPlano {
  id: number;
  desdeMinutos: number;
  hastaMinutos: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
  motivo: string | null;
  activo: boolean;
}
