"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

function volver(id: number, error?: string): never {
  const destino = `/personal/empleados/${id}`;
  redirect(error ? `${destino}?errorVinculo=${encodeURIComponent(error)}` : destino);
}

/** UC-97: reingreso del legajo egresado con unidad y categoría nuevas. */
export async function guardarReingreso(id: number, form: FormData): Promise<void> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) volver(id, "Tu sesión expiró. Volvé a ingresar.");
  const numero = (campo: string) => Number(form.get(campo));
  const fechaRaw = form.get("fechaReingreso");
  const fechaReingreso = typeof fechaRaw === "string" ? fechaRaw : "";
  const unidadId = numero("unidadId");
  const categoriaId = numero("categoriaId");
  if (!Number.isSafeInteger(unidadId) || unidadId < 1 || !Number.isSafeInteger(categoriaId) || categoriaId < 1) {
    volver(id, "Elegí la unidad y la categoría del reingreso.");
  }
  try {
    await personal.registrarReingreso(actor, idDe<"Empleado">(id), { fechaReingreso, unidadId, categoriaId });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensajes: Record<string, string> = {
      "AUT-SIN-PERMISO": "No tenés permiso para registrar reingresos.",
      "EMP-NO-ENCONTRADO": "No se encontró ese legajo.",
      "LEG-NO-EGRESADO": "Ese legajo no está egresado: no corresponde un reingreso.",
      "LEG-FECHAS-INVALIDAS": "La fecha de reingreso tiene que ser posterior a la fecha de egreso.",
      "LEG-ASIGNACION-INVALIDA": "La unidad o la categoría elegida ya no están disponibles.",
      "LEG-FECHA-INVALIDA": "Revisá la fecha de reingreso.",
    };
    volver(id, mensajes[error.codigo] ?? "No se pudo registrar el reingreso.");
  }
  revalidatePath(`/personal/empleados/${id}`);
  volver(id);
}
