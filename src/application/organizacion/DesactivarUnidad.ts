import { exigirAlcanceSobreUnidad, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";
import { DomainError } from "@/domain/shared/DomainError";
import type { UnidadNegocioId } from "@/domain/shared/Ids";

export function crearDesactivarUnidad(uow: UnitOfWork) {
  return async (actor: ContextoUsuario, id: UnidadNegocioId): Promise<void> => {
    exigirPermiso(actor, "organizacion:administrar");
    exigirAlcanceSobreUnidad(actor, id);
    const existe = await uow.ejecutar(actor, ({ organizacion }) => organizacion.desactivarUnidad(id));
    if (!existe) throw new DomainError("ORG-UNIDAD-NO-ENCONTRADA");
  };
}
