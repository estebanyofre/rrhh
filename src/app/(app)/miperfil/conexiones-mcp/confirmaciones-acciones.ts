"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

const RUTA = "/miperfil/conexiones-mcp";
const MENSAJES: Record<string, string> = {
  "AUT-SIN-PERMISO": "No tenés permiso para resolver confirmaciones MCP.",
  "AUT-SIN-EMPRESA": "Tu sesión no tiene una empresa activa.",
  "AUT-SESION-PENDIENTE": "Tu sesión todavía no está verificada.",
  "MCP-CONFIRMACION-INVALIDA": "La solicitud ya no está pendiente o venció.",
  "AUT-FUERA-DE-ALCANCE": "La solicitud no pertenece a tu empresa activa.",
};

async function resolver(
  form: FormData,
  accion: "confirmarConfirmacion" | "rechazarConfirmacion",
): Promise<EstadoConfirmacion> {
  const { sesion, conexionesMcp } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) redirect("/login");
  const valor = form.get("confirmacionId");
  const texto = typeof valor === "string" ? valor.trim() : "";
  if (!/^[1-9]\d{0,18}$/.test(texto) || BigInt(texto) > 9223372036854775807n) {
    return { error: "La solicitud elegida no es válida." };
  }
  try {
    await conexionesMcp[accion](actor, Number(texto));
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: MENSAJES[error.codigo] ?? "No se pudo resolver la solicitud." };
    }
    throw error;
  }
  revalidatePath(RUTA);
  return {};
}

export async function confirmarSolicitud(
  _estado: EstadoConfirmacion,
  form: FormData,
): Promise<EstadoConfirmacion> {
  return resolver(form, "confirmarConfirmacion");
}

export async function rechazarSolicitud(
  _estado: EstadoConfirmacion,
  form: FormData,
): Promise<EstadoConfirmacion> {
  return resolver(form, "rechazarConfirmacion");
}
