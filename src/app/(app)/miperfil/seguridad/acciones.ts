"use server";

import { redirect } from "next/navigation";
import type { InscripcionDobleFactor } from "@/application/shared/DobleFactor";
import type {
  EstadoConfirmacionCodigos,
} from "@/components/seguridad/FormulariosSeguridad";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

export interface EstadoActivacion {
  readonly error?: string;
  readonly inscripcion?: InscripcionDobleFactor;
}

/**
 * UC-65 a UC-70 (TK-56): la configuración de seguridad es propia de cada
 * usuario. El actor siempre sale de la sesión verificada por el servidor,
 * nunca del formulario.
 */
async function actorActual() {
  const actor = await crearContenedor().sesion.actual();
  if (!actor) redirect("/login");
  return actor;
}

function mensajeDe(error: unknown): string | never {
  if (error instanceof DomainError) {
    switch (error.codigo) {
      case "DFA-CODIGO-INVALIDO":
        return "El código no es correcto. Revisá el código de la app e intentalo de nuevo.";
      case "AUT-YA-ACTIVO":
        return "El doble factor ya está activo en tu cuenta.";
      case "AUT-SESION-PENDIENTE":
        return "Tu sesión todavía no está verificada. Completá el código de la app para seguir.";
      case "DFA-SIN-FACTOR":
        return "Tu cuenta no tiene el doble factor activo.";
      case "DFA-DISPOSITIVO-NO-ENCONTRADO":
        return "Ese dispositivo ya no está en la lista.";
    }
  }
  throw error;
}

export async function iniciarActivacion(
  _estado: EstadoActivacion,
  _formData: FormData,
): Promise<EstadoActivacion> {
  const actor = await actorActual();
  try {
    return { inscripcion: await crearContenedor().dobleFactor.iniciarActivacion(actor) };
  } catch (error) {
    return { error: mensajeDe(error) };
  }
}

export async function confirmarActivacion(
  _estado: EstadoConfirmacionCodigos,
  formData: FormData,
): Promise<EstadoConfirmacionCodigos> {
  const actor = await actorActual();
  const factorId = String(formData.get("factorId") ?? "");
  const codigo = String(formData.get("codigo") ?? "");
  if (!factorId) return { error: "Falta la activación empezada. Volvé a empezar el alta." };
  try {
    const { codigosRespaldo } = await crearContenedor().dobleFactor.confirmarActivacion(actor, factorId, codigo);
    return { codigosRespaldo: [...codigosRespaldo] };
  } catch (error) {
    return { error: mensajeDe(error) };
  }
}

export async function regenerarCodigos(
  _estado: EstadoConfirmacionCodigos,
  _formData: FormData,
): Promise<EstadoConfirmacionCodigos> {
  const actor = await actorActual();
  try {
    const { codigosRespaldo } = await crearContenedor().dobleFactor.regenerarCodigos(actor);
    return { codigosRespaldo: [...codigosRespaldo] };
  } catch (error) {
    return { error: mensajeDe(error) };
  }
}

export async function revocarDispositivo(
  _estado: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const actor = await actorActual();
  const id = Number(formData.get("dispositivo"));
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El dispositivo no es válido." };
  try {
    await crearContenedor().dobleFactor.revocarDispositivo(actor, id);
    return {};
  } catch (error) {
    return { error: mensajeDe(error) };
  }
}

export async function desactivarDobleFactor(
  _estado: { error?: string },
  _formData: FormData,
): Promise<{ error?: string }> {
  const actor = await actorActual();
  try {
    await crearContenedor().dobleFactor.desactivar(actor);
    return {};
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "DFA-NO-DESACTIVADO") {
      return { error: "No se pudo desactivar el doble factor. Verificá tu sesión e intentalo de nuevo." };
    }
    return { error: mensajeDe(error) };
  }
}
