"use server";

import { redirect } from "next/navigation";
import type { EstadoAcceso } from "@/components/acceso/tipos";
import { crearContenedor } from "@/lib/container";

/**
 * Paso final de invitación y de recuperación (UC-59/UC-60, RN-AUT-15): el
 * enlace abre sesión vía verifyOtp y acá se crea la contraseña. En
 * recuperación la clave se cambia aunque después no haya acceso activo;
 * lo que no hace el enlace es activar membresías ni aceptar invitaciones.
 */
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

  const { autenticacion, dobleFactor, sesion } = crearContenedor();
  const esRecuperacion = tipo === "recovery";
  if (!token || !(await autenticacion.verificarInvitacion(token, tipo))) {
    return {
      error: esRecuperacion
        ? "El enlace para restablecer tu contraseña no es válido o venció. Pedí uno nuevo desde «¿Olvidaste tu contraseña?»."
        : "El enlace de invitación no es válido o venció. Pedí uno nuevo.",
    };
  }

  if (!esRecuperacion) {
    if (!await sesion.actual() || !await autenticacion.actualizarPassword(password)) {
      await autenticacion.cerrarSesion();
      return { error: "No se pudo completar la invitación. Pedí un nuevo enlace." };
    }
    redirect("/");
  }

  // TK-56: con el doble factor activo, la sesión del enlace no alcanza el
  // nivel que el proveedor exige para cambiar la clave; se usa la vía de
  // recuperación del adaptador (RN-AUT-21).
  if (!await autenticacion.actualizarPasswordRecuperada(password)) {
    await autenticacion.cerrarSesion();
    return { error: "No se pudo restablecer tu contraseña. Pedí un nuevo enlace." };
  }

  // TK-56 (RN-AUT-21): cambiar la clave por recuperación revoca los
  // dispositivos recordados, las sesiones verificadas y los códigos de
  // respaldo del usuario, aunque después no tenga acceso activo.
  const identidad = await sesion.verificar();
  if (identidad) await dobleFactor.revocarDatosAlCambiarClave(identidad);

  const usuario = await sesion.actual();
  if (!usuario) {
    await autenticacion.cerrarSesion();
    redirect("/login?motivo=clave-cambiada-sin-acceso");
  } else if (usuario.esSuperAdmin) {
    redirect("/plataforma");
  } else if (usuario.empresaId === null) {
    redirect("/empresas");
  } else {
    redirect("/");
  }
}
