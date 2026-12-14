"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

const MENSAJES: Record<string, string> = {
  "AUT-SIN-PERMISO": "No tenés permiso para gestionar la conservación de este documento.",
  "AUT-FUERA-DE-ALCANCE": "El documento no pertenece a tu empresa activa.",
  "AUT-SESION-PENDIENTE": "Tu sesión todavía no está verificada.",
  "DOC-CONSERVACION-MOTIVO-REQUERIDO": "Escribí un motivo de hasta 500 caracteres.",
  "DOC-CONSERVACION-YA-BLOQUEADO": "El documento ya está bloqueado por conservación.",
  "DOC-CONSERVACION-INVALIDO": "El bloqueo elegido ya no está vigente.",
  "DOC-CONSERVACION-YA-LEVANTADO": "El bloqueo elegido ya no está vigente.",
  "DOC-SOLICITUD-INVALIDA": "La solicitud elegida no es válida.",
  "DOC-SOLICITUD-TIPO-INVALIDO": "La solicitud elegida no es válida.",
  "DOC-SOLICITUD-DOCUMENTO-INVALIDO": "El documento elegido no es válido.",
  "DOC-SOLICITUD-YA-ATENDIDA": "La solicitud ya fue atendida.",
  "DOC-TIPO-INVALIDO": "El documento elegido no es válido.",
};

function mensajeDe(error: unknown): string {
  if (error instanceof DomainError) return MENSAJES[error.codigo] ?? "No se pudo completar la operación.";
  throw error;
}

function idGrande(form: FormData, campo: string): number | null {
  const valor = form.get(campo);
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return /^[1-9]\d{0,18}$/.test(texto) && BigInt(texto) <= 9223372036854775807n ? Number(texto) : null;
}

function rutaValida(form: FormData): string {
  const valor = form.get("ruta");
  return typeof valor === "string" && valor.startsWith("/") && !valor.startsWith("//") && !valor.includes("\\")
    ? valor
    : "/personal/empleados";
}

async function actorActual() {
  const actor = await crearContenedor().sesion.actual();
  if (!actor) redirect("/login");
  return actor;
}

export async function bloquearDocumento(
  _estado: EstadoConfirmacion,
  form: FormData,
): Promise<EstadoConfirmacion> {
  const actor = await actorActual();
  const tipo = form.get("tipoDocumento");
  const documentoId = idGrande(form, "documentoId");
  const motivo = typeof form.get("motivo") === "string" ? String(form.get("motivo")) : "";
  if ((tipo !== "LEGAJO" && tipo !== "CERTIFICADO") || documentoId === null) {
    return { error: "El documento elegido no es válido." };
  }
  try {
    await crearContenedor().conservacion.registrarBloqueo(actor, tipo, documentoId, motivo);
  } catch (error) {
    return { error: mensajeDe(error) };
  }
  revalidatePath(rutaValida(form));
  return { ok: true };
}

export async function crearSolicitudTitular(
  _estado: EstadoConfirmacion,
  form: FormData,
): Promise<EstadoConfirmacion> {
  const actor = await actorActual();
  const tipo = form.get("tipoSolicitud");
  if (tipo !== "ACCESO" && tipo !== "RECTIFICACION" && tipo !== "SUPRESION") {
    return { error: "Elegí un tipo de solicitud válido." };
  }
  const documento = form.get("documento");
  let documentoTipo: "LEGAJO" | "CERTIFICADO" | null = null;
  let documentoId: number | null = null;
  if (typeof documento === "string" && documento.trim() !== "") {
    const [tipoDocumento, idTexto] = documento.split(":");
    if ((tipoDocumento !== "LEGAJO" && tipoDocumento !== "CERTIFICADO") || !idTexto) {
      return { error: "El documento elegido no es válido." };
    }
    documentoTipo = tipoDocumento;
    documentoId = /^[1-9]\d{0,18}$/.test(idTexto) && BigInt(idTexto) <= 9223372036854775807n ? Number(idTexto) : null;
    if (documentoId === null) return { error: "El documento elegido no es válido." };
  }
  try {
    await crearContenedor().conservacion.crearSolicitud(actor, tipo, documentoTipo, documentoId);
  } catch (error) {
    return { error: mensajeDe(error) };
  }
  revalidatePath(rutaValida(form));
  return { ok: true };
}

export async function atenderSolicitudTitular(
  _estado: EstadoConfirmacion,
  form: FormData,
): Promise<EstadoConfirmacion> {
  const actor = await actorActual();
  const solicitudId = idGrande(form, "solicitudId");
  if (solicitudId === null) return { error: "La solicitud elegida no es válida." };
  try {
    await crearContenedor().conservacion.atenderSolicitud(actor, solicitudId);
  } catch (error) {
    return { error: mensajeDe(error) };
  }
  revalidatePath(rutaValida(form));
  return { ok: true };
}

export async function levantarBloqueo(
  _estado: EstadoConfirmacion,
  form: FormData,
): Promise<EstadoConfirmacion> {
  const actor = await actorActual();
  const bloqueoId = idGrande(form, "bloqueoId");
  const motivo = typeof form.get("motivo") === "string" ? String(form.get("motivo")) : "";
  if (bloqueoId === null) return { error: "El bloqueo elegido no es válido." };
  try {
    await crearContenedor().conservacion.levantarBloqueo(actor, bloqueoId, motivo);
  } catch (error) {
    return { error: mensajeDe(error) };
  }
  revalidatePath(rutaValida(form));
  return { ok: true };
}
