"use server";

import { redirect } from "next/navigation";
import type { EstadoAcceso } from "@/components/acceso/tipos";
import { crearContenedor } from "@/lib/container";

export async function aceptarInvitacion(
  token: string,
  tipo: "invite" | "recovery",
  _estado: EstadoAcceso,
  datos: FormData,
): Promise<EstadoAcceso> {
  const password = datos.get("password");
  if (typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72) {
    return { error: "Ingresá una contraseña de al menos 8 caracteres y hasta 72 bytes." };
  }

  const { autenticacion, sesion } = crearContenedor();
  if (!token || !(await autenticacion.verificarInvitacion(token, tipo))) {
    return { error: "El enlace de invitación no es válido o venció. Pedí uno nuevo." };
  }

  if (!await sesion.actual() || !await autenticacion.actualizarPassword(password)) {
    await autenticacion.cerrarSesion();
    return { error: "No se pudo completar la invitación. Pedí un nuevo enlace." };
  }

  redirect("/");
}
