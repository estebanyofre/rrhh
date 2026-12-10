import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";
import type { EmpresaId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";

const tiposPermitidos = new Set(["image/png", "image/jpeg", "image/webp"]);
const maximoBytes = 2 * 1024 * 1024;

/**
 * UC-40: cambiar el logo de la única empresa. Requiere
 * `organizacion:administrar`. Sube el archivo nuevo, fija la ruta y recién
 * entonces borra el anterior: si algo falla, la fila nunca apunta a un
 * archivo que no existe.
 */
export function crearCambiarLogoEmpresa(
  uow: UnitOfWork,
  archivos: { subir(empresa: EmpresaId, archivo: File): Promise<string>; borrar(ruta: string): Promise<void> },
) {
  return async (actor: ContextoUsuario, archivo: File): Promise<void> => {
    exigirPermiso(actor, "organizacion:administrar");
    if (!tiposPermitidos.has(archivo.type) || archivo.size === 0 || archivo.size > maximoBytes) {
      throw new DomainError("ORG-EMPRESA-LOGO-INVALIDO");
    }

    const empresa = await uow.ejecutar(actor, ({ organizacion }) => organizacion.obtenerEmpresa());
    if (!empresa) throw new DomainError("ORG-EMPRESA-NO-CONFIGURADA");
    const ruta = await archivos.subir(empresa.id, archivo);
    try {
      const fijada = await uow.ejecutar(actor, ({ organizacion }) => organizacion.fijarLogo(ruta));
      if (!fijada) throw new DomainError("ORG-EMPRESA-NO-CONFIGURADA");
    } catch (error) {
      try {
        await archivos.borrar(ruta);
      } catch (errorLimpieza) {
        throw new AggregateError([error, errorLimpieza], "Falló el guardado y la eliminación del logo.");
      }
      throw error;
    }
    const anterior = empresa.logoPath;
    if (anterior) await archivos.borrar(anterior);
  };
}
