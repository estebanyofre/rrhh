import type { NuevaUnidadNegocio } from "@/domain/organizacion/repositories/OrganizacionRepository";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";

export function crearRegistrarUnidad(uow: UnitOfWork) {
  return async (usuario: ContextoUsuario, unidad: Omit<NuevaUnidadNegocio, "empresaId"> & Partial<Pick<NuevaUnidadNegocio, "empresaId">>) => {
    exigirPermiso(usuario, "organizacion:administrar");
    const id = await uow.ejecutar(usuario, async ({ organizacion }) => {
      const empresaId = unidad.empresaId ?? await organizacion.obtenerEmpresaUnica();
      if (!empresaId) throw new DomainError("ORG-EMPRESA-NO-CONFIGURADA");
      return organizacion.registrarUnidad({ ...unidad, empresaId });
    });
    if (id === null) throw new DomainError("ORG-CODIGO-DUPLICADO", { codigo: unidad.codigo });
    return id;
  };
}
