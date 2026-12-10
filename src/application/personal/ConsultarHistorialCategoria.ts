import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { IdDe } from "@/domain/shared/Ids";
import type { CategoriaResumen } from "./ListarCategorias";

export type PrecioCategoriaResumen = {
  readonly id: string;
  readonly importe: string;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
  readonly motivo: string | null;
  /** Alguna línea de planilla —en cualquier estado, incluso borrador— usa este precio (RN-CAT-07, M1.3). */
  readonly enUso: boolean;
};

export type HistorialCategoria = Omit<CategoriaResumen, "importe" | "vigenteDesde"> & {
  readonly precios: readonly PrecioCategoriaResumen[];
};

export function crearConsultarHistorialCategoria(lector: {
  consultarHistorial(actor: ContextoUsuario, id: IdDe<"Categoria">): Promise<HistorialCategoria | null>;
}) {
  return (actor: ContextoUsuario, id: IdDe<"Categoria">) => {
    exigirPermiso(actor, "categorias:administrar");
    return lector.consultarHistorial(actor, id);
  };
}
