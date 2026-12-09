"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import type { EstadoAltaUnidad } from "@/components/organizacion/FormularioAltaUnidad";
import { crearContenedor } from "@/lib/container";

function leerIdUnidad(form: FormData) {
  const valor = form.get("unidad");
  const id = typeof valor === "string" && /^[1-9]\d*$/.test(valor) ? Number(valor) : NaN;
  return Number.isSafeInteger(id) ? idDe<"UnidadNegocio">(id) : null;
}

export async function guardarDesactivacionUnidad(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { sesion, organizacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("organizacion:administrar")) return { error: "No tenés permiso para desactivar unidades." };
  const id = leerIdUnidad(form);
  if (id === null) return { error: "La unidad no es válida." };
  try {
    await organizacion.desactivarUnidad(actor, id);
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "ORG-UNIDAD-CON-EMPLEADOS") {
      return { error: "La unidad tiene empleados con asignación vigente y no se puede desactivar." };
    }
    if (error instanceof DomainError && ["ORG-UNIDAD-NO-ENCONTRADA", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return { error: "La unidad no está disponible para desactivar." };
    }
    throw error;
  }
  revalidatePath("/administracion/unidades");
  redirect("/administracion/unidades?desactivada=1");
}

export async function guardarNombreUnidad(_: { error?: string; nombre?: string }, form: FormData) {
  const { sesion, organizacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("organizacion:administrar")) return { error: "No tenés permiso para editar unidades." };
  const id = leerIdUnidad(form);
  const nombreIngresado = form.get("nombre");
  const nombre = typeof nombreIngresado === "string" ? nombreIngresado.trim() : "";
  if (id === null) return { error: "La unidad no es válida.", nombre };
  if (!nombre) return { error: "Ingresá el nombre.", nombre };
  try {
    await organizacion.renombrarUnidad(actor, id, nombre);
  } catch (error) {
    if (error instanceof DomainError && ["ORG-UNIDAD-NO-ENCONTRADA", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return { error: "La unidad no está disponible para editar.", nombre };
    }
    throw error;
  }
  revalidatePath("/administracion/unidades");
  redirect("/administracion/unidades?editada=1");
}

export async function guardarUnidad(_: EstadoAltaUnidad, form: FormData): Promise<EstadoAltaUnidad> {
  const { sesion, organizacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("organizacion:administrar")) return { error: "No tenés permiso para crear unidades." };

  const codigoIngresado = form.get("codigo");
  const nombreIngresado = form.get("nombre");
  const codigo = typeof codigoIngresado === "string" ? codigoIngresado.trim() : "";
  const nombre = typeof nombreIngresado === "string" ? nombreIngresado.trim() : "";
  if (!codigo || !nombre) {
    return {
      codigo, nombre,
      errorCodigo: !codigo ? "Ingresá el código." : undefined,
      errorNombre: !nombre ? "Ingresá el nombre." : undefined,
    };
  }

  try {
    await organizacion.registrarUnidad(actor, { codigo, nombre });
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "ORG-CODIGO-DUPLICADO") {
      return { codigo, nombre, errorCodigo: "Ya existe una unidad con ese código en la empresa." };
    }
    if (error instanceof DomainError && error.codigo === "ORG-EMPRESA-NO-CONFIGURADA") {
      return { codigo, nombre, error: "Para crear una unidad debe haber una sola empresa configurada." };
    }
    throw error;
  }
  revalidatePath("/administracion/unidades");
  return { creada: true };
}
