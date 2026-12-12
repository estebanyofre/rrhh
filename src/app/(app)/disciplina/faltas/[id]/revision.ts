"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoRevision } from "@/components/disciplina/FormularioRevision";

export async function resolverJustificacion(id: string, _: EstadoRevision, form: FormData): Promise<EstadoRevision> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:revisar")) return { error: "No tenés permiso para revisar esta falta." };
  const decision = form.get("decision");
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || (decision !== "aprobar" && decision !== "rechazar")) {
    return { error: "La falta o la decisión no son válidas." };
  }
  const texto = form.get("motivo");
  const motivo = typeof texto === "string" ? texto.trim() : "";
  if (decision === "rechazar" && !motivo) return { error: "Ingresá el motivo del rechazo." };
  try {
    await disciplina.revisarJustificacion(actor, idDe<"Falta">(Number(id)), decision === "aprobar", motivo || undefined);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "FAL-MOTIVO-REQUERIDO": return { error: "Ingresá el motivo del rechazo." };
      case "FAL-TRANSICION-INVALIDA": return { error: "La justificación ya no está pendiente de revisión." };
      case "FAL-PERIODO-PAGADO": return { error: "La falta pertenece a un período con planilla pagada y no se puede modificar." };
      case "AUT-SIN-PERMISO":
      case "AUT-FUERA-DE-ALCANCE": return { error: "No tenés acceso para revisar esta falta." };
      default: throw error;
    }
  }
  revalidatePath("/disciplina/faltas");
  revalidatePath(`/disciplina/faltas/${id}`);
  // TK-49: la confirmación viaja en la URL y la muestra la página, fuera del
  // formulario que el refresco reemplaza al cambiar el estado.
  redirect(`/disciplina/faltas/${id}?revision=guardada`);
}
