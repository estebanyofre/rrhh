import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";
import type { Empresa } from "@/domain/organizacion/Empresa";

/**
 * UC-40: consultar los datos de la única empresa, para la pantalla de
 * configuración. Requiere `organizacion:administrar`. Devuelve null cuando
 * todavía no hay una empresa configurada.
 */
export function crearConsultarEmpresa(uow: UnitOfWork) {
  return async (actor: ContextoUsuario): Promise<Empresa | null> => {
    exigirPermiso(actor, "organizacion:administrar");
    return uow.ejecutar(actor, ({ organizacion }) => organizacion.obtenerEmpresa());
  };
}
