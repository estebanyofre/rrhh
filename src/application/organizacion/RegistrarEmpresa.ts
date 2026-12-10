import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";
import type { DatosEmpresa } from "@/domain/organizacion/repositories/OrganizacionRepository";
import { DomainError } from "@/domain/shared/DomainError";

/** Texto que pasó el campo de un formulario: recortado, vacío si no escribió nada. */
const texto = (valor: string): string => valor.trim();
const OPCIONAL_A_NULO = (texto: string): string | null => (texto === "" ? null : texto);

/**
 * UC-40: dar de alta la primera empresa, cuando todavía no hay ninguna
 * configurada. Requiere `organizacion:administrar` y falla con
 * `ORG-EMPRESA-YA-CONFIGURADA` si ya existe una.
 */
export function crearRegistrarEmpresa(uow: UnitOfWork) {
  return async (actor: ContextoUsuario, datos: DatosEmpresa): Promise<void> => {
    exigirPermiso(actor, "organizacion:administrar");

    const normalizados: DatosEmpresa = {
      nombre: texto(datos.nombre),
      razonSocial: OPCIONAL_A_NULO(texto(datos.razonSocial ?? "")),
      cuit: OPCIONAL_A_NULO(texto(datos.cuit ?? "")),
      nombreFantasia: OPCIONAL_A_NULO(texto(datos.nombreFantasia ?? "")),
    };
    if (!normalizados.nombre) throw new DomainError("ORG-EMPRESA-NOMBRE-VACIO");
    if (normalizados.cuit !== null && !/^\d{11}$/.test(normalizados.cuit)) {
      throw new DomainError("ORG-EMPRESA-CUIT-INVALIDO");
    }

    const registrada = await uow.ejecutar(actor, ({ organizacion }) =>
      organizacion.registrarEmpresa(normalizados));
    if (!registrada) throw new DomainError("ORG-EMPRESA-YA-CONFIGURADA");
  };
}
