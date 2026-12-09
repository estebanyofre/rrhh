import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId, IdDe } from "@/domain/shared/Ids";

export interface AltaCategoria {
  readonly empresaId?: EmpresaId;
  readonly codigo: string;
  readonly nombre: string;
  readonly modalidad: "MENSUAL" | "HORARIA";
  readonly importeCentavos: number;
  readonly vigenteDesde: string;
}

export interface RegistroCategorias {
  /** La categoría y su primer precio se guardan juntos en una transacción. */
  registrarConPrimerPrecio(actor: ContextoUsuario, datos: AltaCategoria): Promise<IdDe<"Categoria">>;
}

export function crearAltaCategoria(registro: RegistroCategorias) {
  return async (actor: ContextoUsuario, datos: AltaCategoria): Promise<IdDe<"Categoria">> => {
    exigirPermiso(actor, "categorias:administrar");
    if (!Number.isSafeInteger(datos.importeCentavos) || datos.importeCentavos <= 0) {
      throw new DomainError("CAT-IMPORTE-INVALIDO");
    }
    return registro.registrarConPrimerPrecio(actor, datos);
  };
}
