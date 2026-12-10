import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";

export interface CambioPrecioCategoria {
  readonly categoriaId: IdDe<"Categoria">;
  readonly importeCentavos: number;
  readonly vigenteDesde: string;
  readonly motivo?: string;
}

export interface RegistroCambiosPrecio {
  cambiar(actor: ContextoUsuario, datos: CambioPrecioCategoria): Promise<string | null | void>;
}

export function crearCambioPrecioCategoria(registro: RegistroCambiosPrecio) {
  return async (actor: ContextoUsuario, datos: CambioPrecioCategoria) => {
    exigirPermiso(actor, "categorias:administrar");
    if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(datos.vigenteDesde)) {
      throw new DomainError("CAT-FECHA-NO-PRIMER-DIA");
    }
    if (!Number.isSafeInteger(datos.importeCentavos) || datos.importeCentavos <= 0) {
      throw new DomainError("CAT-IMPORTE-INVALIDO");
    }
    const ultimoDiaPagado = await registro.cambiar(actor, datos);
    return Boolean(ultimoDiaPagado && datos.vigenteDesde < ultimoDiaPagado);
  };
}
