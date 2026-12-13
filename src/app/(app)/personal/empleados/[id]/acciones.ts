"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoBajaEmpleado } from "@/components/personal/FormularioBajaEmpleado";
import { idDe } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

export async function clasificarDocumento(id: number, documento: string, _: string, form: FormData): Promise<string> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir") || (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH")) {
    return "No tenés permiso para clasificar documentos.";
  }
  const sensible = form.get("sensible");
  if (!Number.isSafeInteger(id) || id <= 0 || !/^[1-9]\d{0,18}$/.test(documento) ||
    BigInt(documento) > 9223372036854775807n || (sensible !== "si" && sensible !== "no")) {
    return "La clasificación no es válida.";
  }
  if (!await personal.clasificarDocumentoLegajo(actor, idDe<"Empleado">(id), documento, sensible === "si")) {
    return "No tenés acceso para clasificar este documento.";
  }
  revalidatePath(`/personal/empleados/${id}`);
  return "";
}

export async function adjuntarDocumento(id: number, _: string, form: FormData): Promise<string> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return "No tenés permiso para adjuntar documentos.";
  const archivo = form.get("archivo");
  if (!(archivo instanceof File)) return "Seleccioná un archivo.";
  try {
    await personal.adjuntarDocumentoLegajo(actor, idDe<"Empleado">(id), archivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "EMP-DOCUMENTO-ARCHIVO-INVALIDO") return "Elegí un PDF, JPG, PNG o WEBP de hasta 10 MB.";
    if (["AUT-SIN-PERMISO", "EMP-NO-ENCONTRADO"].includes(error.codigo)) return "No tenés acceso para adjuntar a este legajo.";
    throw error;
  }
  revalidatePath(`/personal/empleados/${id}`);
  return "";
}

export async function guardarBajaEmpleado(id: number, _: EstadoBajaEmpleado, form: FormData): Promise<EstadoBajaEmpleado> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No tenés permiso para registrar la baja." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };
  const fecha = form.get("fechaEgreso");
  const razon = form.get("motivo");
  const fechaEgreso = typeof fecha === "string" ? fecha : "";
  const motivo = typeof razon === "string" ? razon.trim() : "";
  if (!z.iso.date().safeParse(fechaEgreso).success || !motivo) {
    return { fechaEgreso, motivo, error: "Completá una fecha de egreso válida y el motivo." };
  }
  try {
    await personal.registrarBajaEmpleado(actor, idDe<"Empleado">(id), fechaEgreso, motivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { fechaEgreso, motivo, error: "No tenés permiso para registrar la baja." };
    if (error.codigo === "EMP-BAJA-INVALIDA") {
      return { fechaEgreso, motivo, error: "No se pudo registrar la baja. Verificá que el legajo siga activo, que el egreso sea posterior al ingreso y que no haya asignaciones posteriores al egreso." };
    }
    throw error;
  }
  revalidatePath("/personal/empleados");
  revalidatePath(`/personal/empleados/${id}`);
  redirect(`/personal/empleados/${id}?vista=historia`);
}
