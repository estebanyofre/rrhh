import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";

/**
 * UC-40: quitar el logo de la única empresa. Requiere
 * `organizacion:administrar`. Primero limpia la ruta y después borra el
 * archivo: si el borrado falla, la empresa ya no lo muestra.
 */
export function crearQuitarLogoEmpresa(
  uow: UnitOfWork,
  archivos: { borrar(ruta: string): Promise<void> },
) {
  return async (actor: ContextoUsuario): Promise<void> => {
    exigirPermiso(actor, "organizacion:administrar");

    const anterior = (await uow.ejecutar(actor, ({ organizacion }) => organizacion.obtenerEmpresa()))?.logoPath ?? null;
    if (!anterior) return;

    const quitada = await uow.ejecutar(actor, ({ organizacion }) => organizacion.fijarLogo(null));
    if (!quitada) return;
    await archivos.borrar(anterior);
  };
}
