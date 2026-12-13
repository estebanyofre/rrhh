"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoBorradoCertificado } from "@/components/disciplina/FormularioBorrarCertificado";

export async function borrarCertificado(
  id: string,
  documento: string,
  _: EstadoBorradoCertificado,
  form: FormData,
): Promise<EstadoBorradoCertificado> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:justificar") || (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH")) {
    return { error: "No tenés permiso para borrar certificados." };
  }
  if (!/^[1-9]\d{0,18}$/.test(id) || !/^[1-9]\d{0,18}$/.test(documento) ||
    !Number.isSafeInteger(Number(id)) ||
    BigInt(id) > 9223372036854775807n || BigInt(documento) > 9223372036854775807n) {
    return { error: "El certificado no es válido." };
  }
  const motivoValor = form.get("motivo");
  const motivo = typeof motivoValor === "string" ? motivoValor.trim() : "";
  if (motivo.length > 500) {
    return { error: "El motivo no puede superar los 500 caracteres. No incluyas datos sensibles." };
  }
  try {
    await disciplina.borrarCertificado(actor, idDe<"Falta">(Number(id)), documento, { motivoConfidencial: motivo });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "AUT-SIN-PERMISO": return { error: "No tenés permiso para borrar este certificado." };
      case "AUT-FUERA-DE-ALCANCE":
      case "DOC-NO-ENCONTRADO": return { error: "El certificado no está disponible." };
      case "DOC-BORRADO-PENDIENTE":
        revalidatePath(`/disciplina/faltas/${id}`);
        return { error: "El borrado quedó pendiente. El certificado ya no está disponible para ver ni descargar y podés reintentar el borrado." };
      case "DOC-EN-USO": return { error: "No se puede borrar el certificado porque está en uso." };
      case "DOC-CONSERVACION": return { error: "No se puede borrar el certificado porque debe conservarse." };
      case "DOC-MOTIVO-REQUERIDO":
      case "DOC-BORRADO-MOTIVO-REQUERIDO": return { error: "Ingresá el motivo del borrado, sin datos sensibles y de hasta 500 caracteres." };
      default: return { error: "No se pudo borrar el certificado. Probá de nuevo." };
    }
  }
  revalidatePath(`/disciplina/faltas/${id}`);
  return { borrado: true };
}
