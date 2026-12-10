import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";
import type { DatosEmpresa } from "@/domain/organizacion/repositories/OrganizacionRepository";
import { DomainError } from "@/domain/shared/DomainError";

/** Texto que pasó el campo de un formulario: recortado, vacío si no escribió nada. */
export const textoDe = (valor: FormDataEntryValue | null): string =>
  typeof valor === "string" ? valor.trim() : "";

const OPCIONAL_A_NULO = (texto: string): string | null => (texto === "" ? null : texto);

/**
 * UC-40: editar los datos comerciales de la única empresa: nombre, razón
 * social, CUIT y nombre de fantasía. Requiere `organizacion:administrar`.
 */
export function crearEditarEmpresa(uow: UnitOfWork) {
  return async (actor: ContextoUsuario, datos: DatosEmpresa): Promise<void> => {
    exigirPermiso(actor, "organizacion:administrar");

    const normalizados: DatosEmpresa = {
      nombre: datos.nombre.trim(),
      razonSocial: OPCIONAL_A_NULO(datos.razonSocial?.trim() ?? ""),
      cuit: OPCIONAL_A_NULO(datos.cuit?.trim() ?? ""),
      nombreFantasia: OPCIONAL_A_NULO(datos.nombreFantasia?.trim() ?? ""),
    };
    if (!normalizados.nombre) throw new DomainError("ORG-EMPRESA-NOMBRE-VACIO");
    if (normalizados.cuit !== null && !/^\d{11}$/.test(normalizados.cuit)) {
      throw new DomainError("ORG-EMPRESA-CUIT-INVALIDO");
    }

    const editada = await uow.ejecutar(actor, ({ organizacion }) => organizacion.editarEmpresa(normalizados));
    if (!editada) throw new DomainError("ORG-EMPRESA-NO-CONFIGURADA");
  };
}
