"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { perfilesParaInvitar } from "@/application/identidad/InvitarUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { esUuid, idDe, uuidDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoInvitacion } from "@/components/acceso/FormularioInvitarUsuario";

const unidadesValidas = z.array(z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int()));
const esquema = z.object({
  email: z.string().trim().pipe(z.email()),
  nombres: z.string().trim().min(1),
  apellido: z.string().trim().min(1),
  unidades: unidadesValidas,
});

export async function guardarEstado(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { identidad, sesion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor || actor.perfil !== "ADMIN" || !actor.permisos.has("usuarios:administrar")) {
    return { error: "No tenés permiso para cambiar el estado de un usuario." };
  }
  const id = form.get("usuario");
  const activo = form.get("activo");
  if (typeof id !== "string" || !esUuid(id) || (activo !== "true" && activo !== "false")) {
    return { error: "El usuario o el estado no es válido." };
  }
  try {
    await identidad.cambiarEstado(actor, uuidDe<"Usuario">(id), activo === "true");
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "USR-NO-ENCONTRADO") {
      return { error: "El usuario ya no está disponible." };
    }
    if (error instanceof DomainError && ["AUT-SIN-PERMISO", "AUT-PERMISO-INSUFICIENTE"].includes(error.codigo)) {
      return { error: "No tenés permiso para cambiar el estado de un usuario." };
    }
    throw error;
  }
  redirect("/administracion/usuarios?estado-actualizado=1");
}

export async function guardarPerfil(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { identidad, sesion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor || actor.perfil !== "ADMIN") return { error: "No tenés permiso para modificar usuarios." };
  const id = form.get("usuario");
  const perfil = perfilesParaInvitar(actor).find((codigo) => codigo === form.get("perfil"));
  const unidades = unidadesValidas.safeParse(form.getAll("unidad"));
  if (typeof id !== "string" || !esUuid(id) || !perfil || !unidades.success) {
    return { error: "Revisá el usuario, el perfil y las unidades." };
  }

  try {
    await identidad.modificarPerfil(actor, uuidDe<"Usuario">(id), perfil,
      unidades.data.map((unidad) => idDe<"UnidadNegocio">(unidad)));
  } catch (error) {
    if (error instanceof DomainError) {
      switch (error.codigo) {
        case "USR-JEFE-SIN-UNIDAD": return { error: "Seleccioná al menos una unidad de negocio." };
        case "USR-NO-ENCONTRADO": return { error: "El usuario ya no está disponible." };
        case "AUT-FUERA-DE-ALCANCE": return { error: "Una de las unidades elegidas ya no está disponible." };
        case "AUT-SIN-PERMISO":
        case "AUT-PERMISO-INSUFICIENTE": return { error: "No se pudo asignar ese perfil con tus permisos actuales." };
      }
    }
    throw error;
  }
  redirect("/administracion/usuarios?perfil-actualizado=1");
}

export async function enviarInvitacion(_: EstadoInvitacion, form: FormData): Promise<EstadoInvitacion> {
  const { identidad, sesion } = crearContenedor();
  const operador = await sesion.actual();
  if (!operador) return { error: "Necesitás iniciar sesión." };

  const perfil = perfilesParaInvitar(operador).find((codigo) => codigo === form.get("perfil"));
  if (!perfil) return { error: "No tenés permiso para asignar ese perfil." };
  const datos = esquema.safeParse({
    email: form.get("email"), nombres: form.get("nombres"), apellido: form.get("apellido"),
    unidades: form.getAll("unidad"),
  });
  if (!datos.success) return { error: "Revisá el nombre, el apellido, el correo y las unidades seleccionadas." };
  const legajo = form.get("empleadoId");
  const empleadoId = legajo === null || legajo === "" ? undefined : Number(legajo);
  if (empleadoId !== undefined && (typeof legajo !== "string" || !/^[1-9]\d*$/.test(legajo) || !Number.isSafeInteger(empleadoId))) {
    return { error: "El legajo seleccionado no es válido." };
  }

  let enlace: string | undefined;
  let pendiente: boolean | undefined = false;
  try {
    ({ enlace, pendiente } = await identidad.invitarUsuario(operador, {
      ...datos.data, perfil, unidades: datos.data.unidades.map((unidad) => idDe<"UnidadNegocio">(unidad)),
      enviarCorreo: form.get("enviarCorreo") === "si",
      ...(empleadoId === undefined ? {} : { empleadoId: idDe<"Empleado">(empleadoId) }),
    }));
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.codigo === "USR-EMAIL-DUPLICADO") return { error: "Ya hay un usuario con ese correo." };
      if (error.codigo === "USR-CORREO-LIMITADO") {
        return { error: "El correo superó el límite de envíos del plan gratuito. Esperá una hora o desmarcá «Enviar por correo» para generar el enlace." };
      }
      if (error.codigo === "USR-EMAIL-INVALIDO") return { error: "El correo no parece válido. Revisá el dominio antes de reintentar." };
      if (error.codigo === "USR-LEGAJO-YA-VINCULADO") return { error: "El legajo ya está vinculado a un usuario." };
      if (error.codigo === "USR-YA-ES-MIEMBRO") return { error: "Ese usuario ya pertenece a esta empresa." };
      if (error.codigo === "USR-SUPERADMIN-NO-INVITABLE") return { error: "La cuenta de super admin no puede sumarse a una empresa." };
      if (error.codigo === "AUT-FUERA-DE-ALCANCE" && empleadoId !== undefined) return { error: "El legajo ya no está disponible." };
      if (error.codigo === "USR-JEFE-SIN-UNIDAD") return { error: "Seleccioná al menos una unidad de negocio." };
      if (error.codigo === "AUT-SIN-PERMISO" || error.codigo === "AUT-PERMISO-INSUFICIENTE") {
        return { error: "No tenés permiso para asignar ese perfil." };
      }
    }
    return { error: "No se pudo completar la invitación. Verificá el estado del usuario antes de reintentar." };
  }
  return { enviada: true, ...(pendiente ? { pendiente: true as const } : {}), ...(enlace ? { enlace } : {}) };
}
