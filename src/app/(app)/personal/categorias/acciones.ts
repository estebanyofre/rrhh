"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoAltaCategoria } from "@/components/personal/FormularioCategoria";
import { leerCentavos } from "./importe";

export async function guardarCategoria(_: EstadoAltaCategoria, form: FormData): Promise<EstadoAltaCategoria> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para crear categorías." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = {
    codigo: texto("codigo"), nombre: texto("nombre"), modalidad: texto("modalidad"),
    importe: texto("importe"), vigenteDesde: texto("vigenteDesde"),
  };
  const { modalidad, codigo, nombre, importe, vigenteDesde } = datos;
  if (!codigo || !nombre || (modalidad !== "MENSUAL" && modalidad !== "HORARIA")) {
    return { datos, error: "Completá el código, el nombre y la modalidad." };
  }
  const importeCentavos = leerCentavos(importe);
  if (importeCentavos <= 0) return { datos, error: "Ingresá un importe mayor que cero, con hasta dos decimales." };
  if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(vigenteDesde)) {
    return { datos, error: "La vigencia debe empezar el primer día de un mes." };
  }
  try {
    await personal.crearCategoria(actor, { codigo, nombre, modalidad, importeCentavos, vigenteDesde });
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "CAT-CODIGO-DUPLICADO") {
      return { datos, error: "Ya existe una categoría con ese código." };
    }
    if (error instanceof DomainError && error.codigo === "ORG-EMPRESA-NO-CONFIGURADA") {
      return { datos, error: "Para crear una categoría debe haber una sola empresa configurada." };
    }
    throw error;
  }
  revalidatePath("/personal/categorias");
  return { creada: true };
}

/** Acción de la fila del listado: desactiva sin borrar y conserva el historial. */
export async function desactivarCategoriaDesdeListado(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para desactivar categorías." };
  const valor = form.get("categoria");
  const id = typeof valor === "string" && /^[1-9]\d*$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(id)) return { error: "La categoría no es válida." };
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
  revalidatePath("/personal/categorias");
  revalidatePath(`/personal/categorias/${id}`);
  return {};
}
