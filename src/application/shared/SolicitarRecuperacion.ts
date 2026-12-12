import type { Autenticacion } from "./Autenticacion";

/**
 * UC-59 (TK-41): quien perdió la contraseña pide el correo de recuperación
 * sin sesión abierta. RN-AUT-16: el resultado nunca revela si el correo
 * existe, está activo o superó el límite de envíos; el proveedor solo
 * devuelve si pudo enviar, y acá se ignora.
 */
export function crearSolicitarRecuperacion(autenticacion: Pick<Autenticacion, "solicitarRecuperacion">) {
  return async (email: string): Promise<void> => {
    const correo = email.trim().toLowerCase();
    if (!correo) return;
    await autenticacion.solicitarRecuperacion(correo);
  };
}
