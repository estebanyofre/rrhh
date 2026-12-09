"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoCargaHoras } from "@/components/liquidacion/FormularioCargaHoras";

export async function cargarHoras(_: EstadoCargaHoras, form: FormData): Promise<EstadoCargaHoras> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return { error: "No tenés permiso para cargar horas." };

  const empleadoId = Number(form.get("empleadoId"));
  const anio = Number(form.get("anio"));
  const mes = Number(form.get("mes"));
  const horasTexto = typeof form.get("horas") === "string" ? (form.get("horas") as string).replace(",", ".").trim() : "";
  const horas = Number(horasTexto);
  const observacionesRaw = form.get("observaciones");
  const observaciones = typeof observacionesRaw === "string" && observacionesRaw.trim() ? observacionesRaw.trim() : null;

  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1
    || !Number.isSafeInteger(anio) || anio < 1900
    || !Number.isSafeInteger(mes) || mes < 1 || mes > 12) {
    return { error: "Revisá el empleado y el período elegidos." };
  }

  try {
    await liquidacion.cargarHoras(actor, idDe<"Empleado">(empleadoId), anio, mes, horas, observaciones);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para cargar horas." };
    if (error.codigo === "AUT-FUERA-DE-ALCANCE") return { error: "Ese empleado está fuera de tu unidad." };
    if (error.codigo === "LIQ-HORAS-INVALIDAS") return { error: "Las horas no pueden ser negativas y llevan hasta dos decimales." };
    if (error.codigo === "LIQ-PERIODO-INVALIDO") return { error: "Elegí un mes válido." };
    if (error.codigo === "EMP-NO-ENCONTRADO") return { error: "No se encontró ese empleado." };
    throw error;
  }
  revalidatePath("/liquidacion/horas");
  return { guardada: true };
}
