import type { UnidadNegocio } from "@/domain/organizacion/UnidadNegocio";
import { empresaId, idDe } from "@/domain/shared/Ids";

/** Una unidad de negocio de prueba, de la única empresa. */
export function unaUnidad(id: number, codigo: string, nombre: string, activa = true): UnidadNegocio {
  return { id: idDe(id), empresaId: empresaId(1), codigo, nombre, activa };
}
