import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";

export function crearDesactivarCategoria(registro: {
  desactivar(actor: ContextoUsuario, id: IdDe<"Categoria">): Promise<boolean>;
}) {
  return async (actor: ContextoUsuario, id: IdDe<"Categoria">): Promise<void> => {
    exigirPermiso(actor, "categorias:administrar");
    if (!await registro.desactivar(actor, id)) throw new DomainError("CAT-NO-ENCONTRADA");
  };
}
