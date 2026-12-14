"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoSolicitud } from "@/components/vacaciones/FormularioSolicitud";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import type { SolicitudVacacionesId } from "@/application/vacaciones/ResolverSolicitudesVacaciones";

export async function solicitarVacaciones(_: EstadoSolicitud, form: FormData): Promise<EstadoSolicitud> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:solicitar")) return { error: "No tenés permiso para solicitar vacaciones." };

  const empleadoId = Number(form.get("empleadoId"));
  const anioPeriodo = Number(form.get("anioPeriodo"));
  const desde = typeof form.get("desde") === "string" ? (form.get("desde") as string) : "";
  const hasta = typeof form.get("hasta") === "string" ? (form.get("hasta") as string) : "";
  const comentarioRaw = form.get("comentario");
  const comentario = typeof comentarioRaw === "string" && comentarioRaw.trim() ? comentarioRaw.trim() : null;
  const excepcionRaw = form.get("excepcion");
  const excepcion = typeof excepcionRaw === "string" && excepcionRaw.trim() ? excepcionRaw.trim() : null;

  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1
      || !Number.isSafeInteger(anioPeriodo) || anioPeriodo < 1900
      || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return { error: "Revisá el período y las fechas elegidas." };
  }

  try {
    await vacaciones.solicitarVacaciones(actor, {
      empleadoId: idDe<"Empleado">(empleadoId), anioPeriodo, desde, hasta, comentario, excepcion,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para solicitar vacaciones." };
    if (error.codigo === "AUT-FUERA-DE-ALCANCE") return { error: "Solo podés pedir vacaciones para tu propio legajo." };
    if (error.codigo === "VAC-FECHAS-INVALIDAS") return { error: "La fecha de fin tiene que ser el mismo día o posterior a la de inicio." };
    if (error.codigo === "VAC-PERIODO-NO-DISPONIBLE") return { error: "Ese período todavía no se puede pedir. Los días se piden desde el 1.º de enero del año siguiente." };
    if (error.codigo === "VAC-FUERA-DE-VENTANA") return { error: "El goce debe caer entre el 1 de octubre y el 30 de abril. Fuera de esa ventana hace falta una excepción documentada (mutuo acuerdo o convenio)." };
    if (error.codigo === "VAC-TRAMO-MENOR-A-SIETE") return { error: "Cada tramo debe durar al menos 7 días corridos. Para un tramo menor, documentá la excepción (mutuo acuerdo o convenio)." };
    if (error.codigo === "VAC-SALDO-NO-CALCULADO") return { error: "Todavía no se calculó el saldo de ese período." };
    if (error.codigo === "VAC-SALDO-INSUFICIENTE") return { error: "No alcanzan los días pendientes de ese período." };
    if (error.codigo === "EMP-NO-ENCONTRADO") return { error: "No se encontró ese empleado." };
    throw error;
  }
  revalidatePath("/vacaciones/solicitudes");
  return { guardada: true };
}

function idSolicitud(form: FormData, objetivo: string): SolicitudVacacionesId | null {
  const texto = /^[1-9]\d*$/.test(objetivo) ? objetivo : String(form.get("solicitud") ?? "");
  return /^[1-9]\d*$/.test(texto) ? idDe<"SolicitudVacaciones">(Number(texto)) : null;
}

function mensajeError(codigo: string): string | null {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para resolver solicitudes de vacaciones.";
    case "AUT-FUERA-DE-ALCANCE": return "Esa solicitud está fuera de tu alcance.";
    case "VAC-TRANSICION-INVALIDA": return "Esa solicitud ya no se puede modificar.";
    case "VAC-SOLICITUD-NO-ENCONTRADA": return "No se encontró esa solicitud.";
    case "VAC-SALDO-INSUFICIENTE": return "Los días pedidos superan el saldo disponible.";
    case "VAC-SOLAPADA": return "Esas fechas se solapan con otras vacaciones ya aprobadas de la misma persona.";
    case "VAC-SALDO-NO-CALCULADO": return "Todavía no se calculó el saldo de ese período.";
    case "VAC-MOTIVO-REQUERIDO": return "Ingresá el motivo del rechazo.";
    case "VAC-AVISO-MEDIO-REQUERIDO": return "Registrá la fecha y el medio del aviso del inicio.";
    default: return null;
  }
}

export async function aprobarSolicitud(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:aprobar")) return { error: "No tenés permiso para aprobar solicitudes." };
  const solicitud = idSolicitud(form, objetivo);
  if (!solicitud) return { error: "La solicitud no es válida." };
  // TK-71 · RN-VAC-17: el aviso escrito del inicio se registra al aprobar.
  const avisoFechaRaw = form.get("avisoFecha");
  const avisoFecha = typeof avisoFechaRaw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(avisoFechaRaw) ? avisoFechaRaw : null;
  const avisoMedioRaw = form.get("avisoMedio");
  const avisoMedio = typeof avisoMedioRaw === "string" && avisoMedioRaw.trim() ? avisoMedioRaw.trim() : null;
  if (Boolean(avisoFecha) !== Boolean(avisoMedio)) {
    return { error: "Registrá la fecha y el medio del aviso del inicio." };
  }
  try {
    const advertencia = await vacaciones.aprobarSolicitud(
      actor, solicitud, avisoFecha && avisoMedio ? { fecha: avisoFecha, medio: avisoMedio } : undefined,
    );
    revalidatePath("/vacaciones/solicitudes");
    // M3.1 · RN-VAC-15: la advertencia de cobertura no bloquea la aprobación;
    // se muestra en el diálogo como información (sin cambiar el resultado).
    return advertencia ? { advertencia } : {};
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
}

/**
 * UC-24 · RN-VAC-15 (M3.1): advertencia de cobertura al elegir fechas, sin
 * guardar nada. Devuelve el texto no bloqueante o null; un error de permiso o
 * de datos no interrumpe la carga del formulario.
 */
export async function consultarCobertura(
  empleadoId: number, desde: string, hasta: string,
): Promise<string | null> {
  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1
      || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return null;
  }
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:solicitar")) return null;
  try {
    return await vacaciones.consultarAdvertenciaCobertura(
      actor, idDe<"Empleado">(empleadoId), desde, hasta);
  } catch (error) {
    if (error instanceof DomainError) return null;
    throw error;
  }
}

export async function rechazarSolicitud(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:aprobar")) return { error: "No tenés permiso para rechazar solicitudes." };
  const solicitud = idSolicitud(form, objetivo);
  if (!solicitud) return { error: "La solicitud no es válida." };
  const motivo = typeof form.get("motivo") === "string" ? (form.get("motivo") as string) : "";
  if (!motivo.trim()) return { error: "Ingresá el motivo del rechazo." };
  try {
    await vacaciones.rechazarSolicitud(actor, solicitud, motivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
  revalidatePath("/vacaciones/solicitudes");
  return {};
}

export async function cancelarSolicitud(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:solicitar")) return { error: "No tenés permiso para cancelar solicitudes." };
  const solicitud = idSolicitud(form, objetivo);
  if (!solicitud) return { error: "La solicitud no es válida." };
  try {
    await vacaciones.cancelarSolicitud(actor, solicitud, null);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje === "No tenés permiso para resolver solicitudes de vacaciones."
      ? "No tenés permiso para cancelar solicitudes."
      : mensaje };
  }
  revalidatePath("/vacaciones/solicitudes");
  return {};
}
