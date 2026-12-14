"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoSolicitudLicencia } from "@/components/licencias/FormularioLicencia";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import type { LicenciaId } from "@/domain/shared/Ids";

const RUTA = "/licencias/solicitudes";

function mensajeError(codigo: string): string | null {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para esta acción.";
    case "AUT-FUERA-DE-ALCANCE": return "Esa licencia está fuera de tu alcance.";
    case "EMP-NO-ENCONTRADO": return "No se encontró ese empleado.";
    case "LIC-FECHAS-INVALIDAS": return "La fecha de fin tiene que ser el mismo día o posterior a la de inicio.";
    case "LIC-SOLAPADA": return "Esas fechas se solapan con una licencia o vacaciones ya cargadas de la misma persona.";
    case "LIC-TIPO-NO-DISPONIBLE": return "Ese tipo de licencia no está disponible.";
    case "LIC-NO-ENCONTRADA": return "No se encontró esa solicitud.";
    case "LIC-TRANSICION-INVALIDA": return "Esa solicitud ya no se puede modificar.";
    case "LIC-MOTIVO-REQUERIDO": return "Ingresá el motivo del rechazo.";
    case "LIC-CERTIFICADO-REQUERIDO": return "Este tipo exige certificado médico presentado; la solicitud no se puede aprobar todavía.";
    case "LIC-CERTIFICADO-REQUIERE-RRHH": return "Las licencias con certificado las resuelve RRHH.";
    default: return null;
  }
}

export async function solicitarLicencia(_: EstadoSolicitudLicencia, form: FormData): Promise<EstadoSolicitudLicencia> {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:solicitar") && !actor?.permisos.has("licencias:cargar")) {
    return { error: "No tenés permiso para solicitar licencias." };
  }

  const empleadoId = Number(form.get("empleadoId"));
  const tipoLicenciaId = Number(form.get("tipoLicenciaId"));
  const desde = typeof form.get("desde") === "string" ? (form.get("desde") as string) : "";
  const hasta = typeof form.get("hasta") === "string" ? (form.get("hasta") as string) : "";
  const motivoRaw = form.get("motivo");
  const motivo = typeof motivoRaw === "string" && motivoRaw.trim() ? motivoRaw.trim() : null;
  const certificadoPresentado = form.get("certificadoPresentado") === "1";

  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1
      || !Number.isSafeInteger(tipoLicenciaId) || tipoLicenciaId < 1
      || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return { error: "Revisá el tipo y las fechas elegidas." };
  }

  const datos = {
    empleadoId: idDe<"Empleado">(empleadoId),
    tipoLicenciaId: idDe<"TipoLicencia">(tipoLicenciaId),
    desde, hasta, motivo, certificadoPresentado,
  };
  const esCargaDeOtro = actor.permisos.has("licencias:cargar")
    && actor.empleadoId !== null && Number(actor.empleadoId) !== empleadoId;
  try {
    if (esCargaDeOtro) {
      await licencias.cargarLicenciaAutorizada(actor, datos);
    } else {
      await licencias.solicitarLicencia(actor, datos);
    }
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
  revalidatePath(RUTA);
  return { guardada: true };
}

function idLicencia(form: FormData, objetivo: string): LicenciaId | null {
  const texto = /^[1-9]\d*$/.test(objetivo) ? objetivo : String(form.get("licencia") ?? "");
  return /^[1-9]\d*$/.test(texto) ? idDe<"Licencia">(Number(texto)) : null;
}

export async function aprobarLicencia(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:aprobar")) return { error: "No tenés permiso para aprobar licencias." };
  const licencia = idLicencia(form, objetivo);
  if (!licencia) return { error: "La solicitud no es válida." };
  try {
    await licencias.aprobarLicencia(actor, licencia);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
  revalidatePath(RUTA);
  return {};
}

export async function rechazarLicencia(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:aprobar")) return { error: "No tenés permiso para rechazar licencias." };
  const licencia = idLicencia(form, objetivo);
  if (!licencia) return { error: "La solicitud no es válida." };
  const motivo = typeof form.get("motivo") === "string" ? (form.get("motivo") as string) : "";
  if (!motivo.trim()) return { error: "Ingresá el motivo del rechazo." };
  try {
    await licencias.rechazarLicencia(actor, licencia, motivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
  revalidatePath(RUTA);
  return {};
}

export async function cancelarLicencia(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:solicitar")) return { error: "No tenés permiso para cancelar licencias." };
  const licencia = idLicencia(form, objetivo);
  if (!licencia) return { error: "La solicitud no es válida." };
  try {
    await licencias.cancelarLicencia(actor, licencia);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
  revalidatePath(RUTA);
  return {};
}
