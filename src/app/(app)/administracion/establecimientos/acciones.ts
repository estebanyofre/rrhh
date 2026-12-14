"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import type { EstadoEstablecimiento } from "@/components/organizacion/FormularioEstablecimiento";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

function textoDe(form: FormData, campo: string): string {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor : "";
}

/** TK-70 · UC-83: alta de establecimiento con código único por empresa. */
export async function guardarEstablecimiento(
  _: EstadoEstablecimiento, form: FormData,
): Promise<EstadoEstablecimiento> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No tenés permiso para crear establecimientos." };
  const datos = {
    codigo: textoDe(form, "codigo"),
    nombre: textoDe(form, "nombre"),
    jurisdiccion: textoDe(form, "jurisdiccion"),
  };
  try {
    await personal.crearEstablecimiento(actor, {
      codigo: datos.codigo.trim(),
      nombre: datos.nombre.trim(),
      jurisdiccion: datos.jurisdiccion.trim() || null,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "LAB-CODIGO-DUPLICADO": return { datos, error: "Ya hay un establecimiento con ese código." };
      case "LAB-CODIGO-REQUERIDO": return { datos, error: "El código es obligatorio." };
      case "LAB-NOMBRE-REQUERIDO": return { datos, error: "El nombre es obligatorio." };
      case "AUT-SIN-PERMISO": return { datos, error: "No tenés permiso para crear establecimientos." };
      default: throw error;
    }
  }
  revalidatePath("/administracion/establecimientos");
  redirect("/administracion/establecimientos?creado=1");
}

/** TK-70 · UC-83: desactivar desde el listado, con confirmación (RN-LAB-04). */
export async function desactivarEstablecimientoDesdeListado(
  _: EstadoConfirmacion, form: FormData,
): Promise<EstadoConfirmacion> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No tenés permiso para desactivar establecimientos." };
  const valor = textoDe(form, "establecimiento");
  const id = /^[1-9]\d*$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(id)) return { error: "El establecimiento no es válido." };
  try {
    await personal.desactivarEstablecimiento(actor, idDe<"Establecimiento">(id));
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "LAB-ESTABLECIMIENTO-CON-ASIGNACIONES":
        return { error: "Hay asignaciones laborales vigentes en este establecimiento." };
      case "LAB-NO-ENCONTRADO":
        return { error: "El establecimiento ya no existe." };
      case "AUT-SIN-PERMISO":
        return { error: "No tenés permiso para desactivar establecimientos." };
      default: throw error;
    }
  }
  revalidatePath("/administracion/establecimientos");
  return {};
}
