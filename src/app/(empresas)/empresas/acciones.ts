"use server";

import { redirect } from "next/navigation";
import { crearContenedor } from "@/lib/container";
import { DomainError } from "@/domain/shared/DomainError";
import { empresaId as aEmpresaId, type EmpresaId } from "@/domain/shared/Ids";
import { fijarEmpresaActiva } from "@/lib/empresaActiva";

/** UC-55/58 (TK-39): elegir empresa, aceptar o rechazar una invitacion. */
function empresaDe(formData: FormData): EmpresaId {
  const numero = Number(formData.get("empresaId"));
  if (!Number.isSafeInteger(numero) || numero <= 0) redirect("/empresas?error=AUT-SIN-MEMBRESIA");
  return aEmpresaId(numero);
}

async function sesionActual() {
  const usuario = await crearContenedor().sesion.actual();
  if (!usuario) redirect("/login");
  return usuario;
}

function volverConError(error: unknown): never {
  if (error instanceof DomainError) redirect(`/empresas?error=${error.codigo}`);
  throw error;
}

export async function elegirEmpresa(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData);
  try {
    await crearContenedor().identidad.elegirEmpresa(usuario, empresaId);
  } catch (error) {
    volverConError(error);
  }
  await fijarEmpresaActiva(empresaId);
  redirect("/");
}

export async function aceptarInvitacion(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData);
  const contenedor = crearContenedor();
  try {
    await contenedor.identidad.aceptarInvitacion(usuario, empresaId);
    await contenedor.identidad.elegirEmpresa(usuario, empresaId);
  } catch (error) {
    volverConError(error);
  }
  await fijarEmpresaActiva(empresaId);
  redirect("/");
}

export async function rechazarInvitacion(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData);
  try {
    await crearContenedor().identidad.rechazarInvitacion(usuario, empresaId);
  } catch (error) {
    volverConError(error);
  }
  redirect("/empresas");
}
