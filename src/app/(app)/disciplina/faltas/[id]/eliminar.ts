"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

export async function eliminarFalta(id: string, _: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:revisar")) return { error: "No tenés permiso para borrar esta falta." };
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return { error: "La falta no es válida." };
  if (form.get("confirmar") !== "si") return { error: "Confirmá que querés borrar la falta." };
  try {
    await disciplina.borrarFalta(actor, idDe<"Falta">(Number(id)));
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "FAL-CON-CERTIFICADOS") {
      return { error: "La falta tiene certificados. Admin o RRHH debe eliminarlos antes de borrar la falta." };
    }
    if (error instanceof DomainError && error.codigo === "FAL-PERIODO-PAGADO") {
      return { error: "La falta pertenece a un período con planilla pagada y no se puede borrar." };
    }
    if (error instanceof DomainError && ["AUT-SIN-PERMISO", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return { error: "La falta no está disponible para borrar." };
    }
    throw error;
  }
  revalidatePath("/disciplina/faltas");
  revalidatePath(`/disciplina/faltas/${id}`);
  revalidatePath("/liquidacion/planillas");
  revalidatePath("/liquidacion/planillas/[periodo]", "page");
  redirect("/disciplina/faltas?borrada=1");
}
