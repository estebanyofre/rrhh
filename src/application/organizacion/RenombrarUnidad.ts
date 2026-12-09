import { exigirAlcanceSobreUnidad, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";
import { DomainError } from "@/domain/shared/DomainError";
import type { UnidadNegocioId } from "@/domain/shared/Ids";

export function crearRenombrarUnidad(uow: UnitOfWork) {
  return async (actor: ContextoUsuario, id: UnidadNegocioId, nombre: string): Promise<void> => {
    exigirPermiso(actor, "organizacion:administrar");
    exigirAlcanceSobreUnidad(actor, id);
    const renombrada = await uow.ejecutar(actor, ({ organizacion }) => organizacion.renombrarUnidad(id, nombre));
    if (!renombrada) throw new DomainError("ORG-UNIDAD-NO-ENCONTRADA");
  };
}
