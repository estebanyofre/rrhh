"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { crearContenedor } from "@/lib/container";
import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPerfil } from "@/application/shared/ContextoUsuario";
import { empresaId as aEmpresaId, esUuid, idDe, uuidDe, type EmpresaId, type UsuarioId } from "@/domain/shared/Ids";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import type { EstadoEnlaceRecuperacion } from "@/components/acceso/AccionRecuperacion";

/** TK-43: acciones de usuarios de plataforma del super admin (UC-61 a UC-64). */
async function sesionActual() {
  const usuario = await crearContenedor().sesion.actual();
  if (!usuario?.esSuperAdmin) redirect("/login");
  return usuario;
}

const texto = (formData: FormData, campo: string): string => String(formData.get(campo) ?? "").trim();

function empresaDe(formData: FormData, destino: string): EmpresaId {
  const numero = Number(formData.get("empresaId"));
  if (!Number.isSafeInteger(numero) || numero <= 0) redirect(`${destino}?error=AUT-FUERA-DE-ALCANCE`);
  return aEmpresaId(numero);
}

function usuarioDe(formData: FormData): UsuarioId | null {
  const id = formData.get("usuario");
  return typeof id === "string" && esUuid(id) ? uuidDe<"Usuario">(id) : null;
}

const esquemaActivo = z.enum(["true", "false"]);
// Los códigos de perfil son del dominio; la interfaz no los importa (RN-ARQ-03).
const CODIGOS_PERFIL = ["ADMIN", "RRHH", "FINANZAS", "JEFE_UNIDAD", "EMPLEADO"] as const satisfies readonly CodigoPerfil[];

/** UC-62: activar o desactivar la membresía elegida en la fila. */
export async function cambiarEstadoMembresia(
  _estado: EstadoConfirmacion,
  formData: FormData,
): Promise<EstadoConfirmacion> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData, "/plataforma/usuarios");
  const objetivo = usuarioDe(formData);
  const datos = esquemaActivo.safeParse(formData.get("activo"));
  if (!objetivo || !datos.success) return { error: "El usuario o el estado no es válido." };
  try {
    await crearContenedor().plataforma.cambiarEstadoMembresia(usuario, empresaId, objetivo, datos.data === "true");
    return {};
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.codigo === "USR-NO-MIEMBRO") return { error: "Ese usuario ya no es miembro de esa empresa." };
      if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para modificar usuarios de plataforma." };
      if (error.codigo === "AUT-FUERA-DE-ALCANCE") return { error: "Esa membresía ya no está disponible." };
    }
    throw error;
  }
}

/**
 * UC-64: genera el enlace de recuperación de la persona elegida en la lista.
 * El formulario solo manda su id; el correo lo resuelve la base y el enlace
 * se muestra una sola vez, sin quedar en la URL ni en logs.
 */
export async function generarEnlaceRecuperacion(
  _estado: EstadoEnlaceRecuperacion,
  formData: FormData,
): Promise<EstadoEnlaceRecuperacion> {
  const usuario = await sesionActual();
  const objetivo = usuarioDe(formData);
  if (!objetivo) return { error: "El usuario no es válido." };
  try {
    const enlace = await crearContenedor().plataforma.generarEnlaceRecuperacion(usuario, objetivo);
    return { enlace };
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.codigo === "USR-NO-MIEMBRO") {
        return { error: "Esa persona no tiene membresías o ya no está disponible." };
      }
      if (error.codigo === "AUT-SIN-PERMISO") {
        return { error: "No tenés permiso para generar enlaces de recuperación." };
      }
    }
    return { error: "No se pudo generar el enlace de recuperación. Verificá el estado del usuario antes de reintentar." };
  }
}

/**
 * UC-72 (TK-56): restablece el doble factor de la persona elegida en la
 * lista. El formulario solo manda su id; la base vuelve a comprobar que
 * tenga membresías y que no sea otra cuenta de super admin.
 */
export async function restablecerDobleFactor(
  _estado: EstadoConfirmacion,
  formData: FormData,
): Promise<EstadoConfirmacion> {
  const usuario = await sesionActual();
  const objetivo = usuarioDe(formData);
  if (!objetivo) return { error: "El usuario no es válido." };
  try {
    await crearContenedor().plataforma.restablecerDobleFactor(usuario, objetivo);
    return {};
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.codigo === "USR-NO-MIEMBRO") {
        return { error: "Esa persona no tiene membresías o ya no está disponible." };
      }
      if (error.codigo === "AUT-SIN-PERMISO" || error.codigo === "AUT-SESION-PENDIENTE") {
        return { error: "No tenés permiso para restablecer el doble factor." };
      }
      if (error.codigo === "DFA-NO-RESTABLECIDO") {
        return { error: "No se pudo restablecer el doble factor. Verificá el estado del usuario antes de reintentar." };
      }
    }
    throw error;
  }
}

/** UC-62: cancela la invitación pendiente de la membresía elegida. */
export async function cancelarInvitacion(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData, "/plataforma/usuarios");
  const objetivo = usuarioDe(formData);
  if (!objetivo) redirect("/plataforma/usuarios?error=USR-NO-MIEMBRO");
  try {
    await crearContenedor().plataforma.cancelarInvitacion(usuario, empresaId, objetivo);
  } catch (error) {
    if (error instanceof DomainError) redirect(`/plataforma/usuarios?error=${error.codigo}`);
    throw error;
  }
  redirect("/plataforma/usuarios?invitacion-cancelada=1");
}

const esquemaEdicion = z.object({
  nombres: z.string().trim().min(1, "Ingresá los nombres."),
  apellido: z.string().trim().min(1, "Ingresá el apellido."),
  perfil: z.enum(CODIGOS_PERFIL),
  unidades: z.array(z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int())),
});

/** UC-62/UC-63: guarda perfil, unidades y nombre de la membresía elegida. */
export async function guardarMembresia(
  _estado: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData, "/plataforma/usuarios");
  const objetivo = usuarioDe(formData);
  const datos = esquemaEdicion.safeParse({
    nombres: texto(formData, "nombres"),
    apellido: texto(formData, "apellido"),
    perfil: texto(formData, "perfil"),
    unidades: formData.getAll("unidad"),
  });
  if (!objetivo || !datos.success) {
    return { error: "Revisá el nombre, el apellido, el perfil y las unidades." };
  }
  try {
    await crearContenedor().plataforma.modificarMembresia(
      usuario, empresaId, objetivo, datos.data.perfil,
      datos.data.unidades.map((unidad) => idDe<"UnidadNegocio">(unidad)),
    );
    await crearContenedor().plataforma.editarNombreUsuario(usuario, objetivo, datos.data.nombres, datos.data.apellido);
  } catch (error) {
    if (error instanceof DomainError) {
      switch (error.codigo) {
        case "USR-JEFE-SIN-UNIDAD": return { error: "Seleccioná al menos una unidad de negocio de esa empresa." };
        case "USR-NO-MIEMBRO": return { error: "Ese usuario ya no es miembro de esa empresa." };
        case "AUT-FUERA-DE-ALCANCE": return { error: "Una de las unidades elegidas ya no está disponible en esa empresa." };
        case "USR-NOMBRE-VACIO": return { error: "Ingresá los nombres y el apellido." };
        case "AUT-SIN-PERMISO": return { error: "No tenés permiso para modificar usuarios de plataforma." };
      }
    }
    throw error;
  }
  redirect("/plataforma/usuarios?membresia-actualizada=1");
}
