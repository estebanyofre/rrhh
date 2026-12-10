"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoNuevoPrecio } from "@/components/personal/FormularioNuevoPrecio";
import type { EstadoEdicionCategoria } from "@/components/personal/FormularioEditarCategoria";
import { leerCentavos } from "../importe";

const errores = new Map([
  ["CAT-FECHA-NO-PRIMER-DIA", "Ingresá el inicio como DD/MM/AAAA, el primer día del mes."],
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
  const datos = { importe: texto("importe"), vigenteDesde: texto("vigenteDesde"), motivo: texto("motivo") };
  // ADR 0008: la interfaz ingresa DD/MM/AAAA (mismo control que la fecha de pago); el dominio sigue en ISO.
  const mapeaFecha = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(datos.vigenteDesde);
  const vigenteDesde = mapeaFecha ? `${mapeaFecha[3]}-${mapeaFecha[2]}-${mapeaFecha[1]}` : "";
  if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(vigenteDesde)) {
    return { datos, error: "Ingresá el inicio como DD/MM/AAAA, el primer día del mes." };
  }
  let retroactivo;
  try {
    retroactivo = await personal.cambiarPrecioCategoria(actor, {
      categoriaId: idDe<"Categoria">(id),
      importeCentavos: leerCentavos(datos.importe),
      vigenteDesde,
      motivo: datos.motivo || undefined,
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? errores.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath("/personal/categorias");
  return retroactivo ? { guardado: true, retroactivo } : { guardado: true };
}

const erroresEdicion = new Map([
  ["CAT-NOMBRE-VACIO", "Ingresá un nombre para la categoría."],
  ["CAT-IMPORTE-INVALIDO", "Ingresá un importe mayor que cero, con hasta dos decimales."],
  ["CAT-FECHA-NO-PRIMER-DIA", "La vigencia debe empezar el primer día de un mes (DD/MM/AAAA)."],
  ["CAT-VIGENCIA-SOLAPADA", "La fecha desde se solapa con el precio anterior. Debe ser posterior a su cierre."],
  ["CAT-PRECIO-EN-USO", "Este precio ya se usó en una planilla y no se puede corregir. Para cambiar el importe, cargá un nuevo precio desde el historial."],
  ["CAT-SIN-PRECIO-VIGENTE", "La categoría no tiene un precio abierto para corregir."],
  ["CAT-NO-ENCONTRADA", "La categoría ya no está disponible."],
]);

/** UC-10: corrige el nombre y, si el formulario trae precio, el importe y la fecha desde del precio vigente. */
export async function guardarEdicion(
  id: number, _: EstadoEdicionCategoria, form: FormData,
): Promise<EstadoEdicionCategoria> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para editar categorías." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = { nombre: texto("nombre"), importe: texto("importe"), vigenteDesde: texto("vigenteDesde") };
  if (!datos.nombre) return { datos, error: "Ingresá un nombre para la categoría." };
  const conPrecio = form.has("importe") || form.has("vigenteDesde");
  // ADR 0008: la interfaz ingresa DD/MM/AAAA (mismo control que la fecha de pago); el dominio sigue en ISO.
  const mapeaFecha = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(datos.vigenteDesde);
  const vigenteDesde = mapeaFecha ? `${mapeaFecha[3]}-${mapeaFecha[2]}-${mapeaFecha[1]}` : "";
  if (conPrecio) {
    if (leerCentavos(datos.importe) <= 0) {
      return { datos, error: "Ingresá un importe mayor que cero, con hasta dos decimales." };
    }
    if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(vigenteDesde)) {
      return { datos, error: "Ingresá la vigencia como DD/MM/AAAA, el primer día del mes." };
    }
  }
  try {
    await personal.editarCategoria(actor, {
      categoriaId: idDe<"Categoria">(id),
      nombre: datos.nombre,
      ...(conPrecio ? { importeCentavos: leerCentavos(datos.importe), vigenteDesde } : {}),
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? erroresEdicion.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath(`/personal/categorias/${id}/editar`);
  revalidatePath("/personal/categorias");
  return { guardada: true };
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
