"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { CanalCertificado, TipoCertificado } from "@/application/personal/GestionarVinculoLaboral";

function volver(id: number, error?: string): never {
  const destino = `/personal/empleados/${id}`;
  redirect(error ? `${destino}?errorVinculo=${encodeURIComponent(error)}` : destino);
}

function mensajeError(codigo: string): string {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para esta operación.";
    case "EMP-NO-ENCONTRADO": return "No se encontró ese legajo.";
    case "LEG-CONSTANCIA-REQUERIDA": return "Ingresá el número de constancia de registración.";
    case "LEG-FECHA-INVALIDA": return "Revisá la fecha ingresada.";
    case "LEG-SIN-EGRESO": return "Los certificados se entregan después de registrar la baja.";
    case "LEG-TIPO-INVALIDO": return "El tipo de certificado no es válido.";
    case "LEG-CANAL-INVALIDO": return "El canal de entrega no es válido.";
    default: return "No se pudo completar la operación.";
  }
}

/** UC-98: guarda la constancia de registración ante ARCA. */
export async function guardarConstancia(id: number, form: FormData): Promise<void> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) volver(id, "Tu sesión expiró. Volvé a ingresar.");
  const texto = form.get("constancia");
  const constancia = typeof texto === "string" ? texto : "";
  try {
    await personal.guardarConstanciaRegistracion(actor, idDe<"Empleado">(id), constancia);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(id, mensajeError(error.codigo));
  }
  revalidatePath(`/personal/empleados/${id}`);
  volver(id);
}

/** UC-99: evidencia de entrega de certificados al egresar. */
export async function registrarCertificado(id: number, form: FormData): Promise<void> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) volver(id, "Tu sesión expiró. Volvé a ingresar.");
  const tipoRaw = form.get("tipo");
  const canalRaw = form.get("canal");
  const fechaRaw = form.get("fechaEntrega");
  const evidenciaRaw = form.get("evidencia");
  const tipo: TipoCertificado =
    tipoRaw === "SEGURIDAD_SOCIAL" || tipoRaw === "CAPACITACIONES" || tipoRaw === "COMPLETO" ? tipoRaw : "TRABAJO";
  const canal: CanalCertificado =
    canalRaw === "DIGITAL" || canalRaw === "ARCA_WEB" ? canalRaw : "FISICO_SEDE";
  try {
    await personal.registrarEntregaCertificado(actor, idDe<"Empleado">(id), {
      tipo,
      canal,
      fechaEntrega: typeof fechaRaw === "string" ? fechaRaw : "",
      evidencia: typeof evidenciaRaw === "string" && evidenciaRaw.trim() ? evidenciaRaw.trim() : null,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(id, mensajeError(error.codigo));
  }
  revalidatePath(`/personal/empleados/${id}`);
  volver(id);
}
