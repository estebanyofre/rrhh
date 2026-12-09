import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";

export interface DatosEdicionCategoria {
  readonly categoriaId: IdDe<"Categoria">;
  /** Nombre nuevo de la categoría (RN-CAT-10). El código y la modalidad no cambian. */
  readonly nombre: string;
  /** Corrección del precio vigente: van juntos o no va ninguno. */
  readonly importeCentavos?: number;
  readonly vigenteDesde?: string;
}

export interface RegistroEdicionCategoria {
  /** Corrige el nombre y, si vienen, el importe y la fecha desde del precio abierto. */
  editar(actor: ContextoUsuario, datos: DatosEdicionCategoria): Promise<void>;
}

export function crearEditarCategoria(registro: RegistroEdicionCategoria) {
  return async (actor: ContextoUsuario, datos: DatosEdicionCategoria): Promise<void> => {
    exigirPermiso(actor, "categorias:administrar");
    if (!datos.nombre.trim()) {
      throw new DomainError("CAT-NOMBRE-VACIO");
    }
    const conImporte = datos.importeCentavos !== undefined;
    const conFecha = datos.vigenteDesde !== undefined;
    if (conImporte !== conFecha) {
      throw new DomainError(conImporte ? "CAT-FECHA-NO-PRIMER-DIA" : "CAT-IMPORTE-INVALIDO");
    }
    if (conFecha && !/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(datos.vigenteDesde!)) {
      throw new DomainError("CAT-FECHA-NO-PRIMER-DIA");
    }
    if (conImporte && (!Number.isSafeInteger(datos.importeCentavos) || datos.importeCentavos! <= 0)) {
      throw new DomainError("CAT-IMPORTE-INVALIDO");
    }
    await registro.editar(actor, datos);
  };
}
