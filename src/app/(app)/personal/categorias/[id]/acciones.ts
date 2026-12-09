"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoNuevoPrecio } from "@/components/personal/FormularioNuevoPrecio";
import { leerCentavos } from "../importe";

const errores = new Map([
  ["CAT-FECHA-NO-PRIMER-DIA", "Ingresá un mes válido con el formato AAAA-MM."],
  ["CAT-VIGENCIA-SOLAPADA", "El nuevo precio debe comenzar después del último inicio de vigencia."],
  ["CAT-SIN-PRECIO-VIGENTE", "La categoría ya no tiene un precio abierto para cambiar."],
  ["CAT-IMPORTE-INVALIDO", "Ingresá un importe mayor que cero, con hasta dos decimales."],
]);

export async function guardarPrecio(id: number, _: EstadoNuevoPrecio, form: FormData): Promise<EstadoNuevoPrecio> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para cambiar precios." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = { importe: texto("importe"), mes: texto("mes"), motivo: texto("motivo") };
  try {
    await personal.cambiarPrecioCategoria(actor, {
      categoriaId: idDe<"Categoria">(id),
      importeCentavos: leerCentavos(datos.importe),
      vigenteDesde: `${datos.mes}-01`,
      motivo: datos.motivo || undefined,
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? errores.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath("/personal/categorias");
  return { guardado: true };
}

export async function desactivarCategoria(id: number): Promise<{ error?: string }> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para desactivar categorías." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };
  try {
    await personal.desactivarCategoria(actor, idDe<"Categoria">(id));
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "CAT-CON-EMPLEADOS") {
      return { error: "La categoría tiene empleados con asignación vigente y no se puede desactivar." };
    }
    if (error instanceof DomainError && error.codigo === "CAT-NO-ENCONTRADA") {
      return { error: "La categoría ya no está disponible." };
    }
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath("/personal/categorias");
  return {};
}
