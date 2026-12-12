"use server";

import { z } from "zod";
import type { EstadoRecuperacion } from "@/components/acceso/FormularioRecuperacion";
import { crearContenedor } from "@/lib/container";

const correo = z.string().trim().toLowerCase().pipe(z.email());

/**
 * UC-59 (TK-41): solicita el correo de recuperación sin sesión abierta.
 * RN-AUT-16: con un correo bien formado la respuesta es siempre la misma;
 * nunca revela si la cuenta existe, está activa o superó el límite de envíos.
 */
export async function solicitarRecuperacion(
  _estado: EstadoRecuperacion,
  formData: FormData,
): Promise<EstadoRecuperacion> {
  const crudo = String(formData.get("email") ?? "");
  const parsed = correo.safeParse(crudo);
  if (!parsed.success) {
    return { error: "Ingresá un correo válido.", email: crudo };
  }
  await crearContenedor().autenticacion.solicitarRecuperacion(parsed.data);
  return { enviada: true, email: parsed.data };
}
