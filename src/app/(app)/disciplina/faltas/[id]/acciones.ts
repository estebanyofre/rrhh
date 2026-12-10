"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoJustificacion } from "@/components/disciplina/FormularioJustificacion";

export async function enviarJustificacion(id: string, _: EstadoJustificacion, form: FormData): Promise<EstadoJustificacion> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:justificar")) return { error: "No tenés permiso para justificar esta falta." };
  const texto = form.get("texto");
  const archivo = form.get("certificado");
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || typeof texto !== "string") {
    return { error: "La falta o el texto no son válidos." };
  }
  try {
    await disciplina.justificarFalta(actor, idDe<"Falta">(Number(id)), texto,
      archivo instanceof File && archivo.size > 0 ? archivo : undefined);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "AUT-FUERA-DE-ALCANCE":
      case "AUT-SIN-PERMISO": return { error: "No tenés acceso para justificar esta falta." };
      case "FAL-TRANSICION-INVALIDA": return { error: "Esta falta ya no admite una justificación." };
      case "FAL-PERIODO-PAGADO": return { error: "La falta pertenece a un período con planilla pagada y no se puede modificar." };
      case "FAL-JUSTIFICACION-INCOMPLETA": return { error: "Ingresá un motivo y, si corresponde, un certificado válido de hasta 10 MB." };
      default: throw error;
    }
  }
  revalidatePath("/disciplina/faltas");
  revalidatePath(`/disciplina/faltas/${id}`);
  return { enviada: true };
}
