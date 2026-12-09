"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoSolicitud } from "@/components/vacaciones/FormularioSolicitud";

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

  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1
      || !Number.isSafeInteger(anioPeriodo) || anioPeriodo < 1900
      || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return { error: "Revisá el período y las fechas elegidas." };
  }

  try {
    await vacaciones.solicitarVacaciones(actor, {
      empleadoId: idDe<"Empleado">(empleadoId), anioPeriodo, desde, hasta, comentario,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para solicitar vacaciones." };
    if (error.codigo === "AUT-FUERA-DE-ALCANCE") return { error: "Solo podés pedir vacaciones para tu propio legajo." };
    if (error.codigo === "VAC-FECHAS-INVALIDAS") return { error: "La fecha de fin tiene que ser el mismo día o posterior a la de inicio." };
    if (error.codigo === "VAC-PERIODO-NO-DISPONIBLE") return { error: "Ese período todavía no se puede pedir. Los días se piden desde el 1.º de enero del año siguiente." };
    if (error.codigo === "VAC-SALDO-NO-CALCULADO") return { error: "Todavía no se calculó el saldo de ese período." };
    if (error.codigo === "VAC-SALDO-INSUFICIENTE") return { error: "No alcanzan los días pendientes de ese período." };
    if (error.codigo === "EMP-NO-ENCONTRADO") return { error: "No se encontró ese empleado." };
    throw error;
  }
  revalidatePath("/vacaciones/solicitudes");
  return { guardada: true };
}
