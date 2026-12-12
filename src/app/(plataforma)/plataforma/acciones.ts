"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { crearContenedor } from "@/lib/container";
import { DomainError } from "@/domain/shared/DomainError";
import { empresaId as aEmpresaId, uuidDe, type EmpresaId } from "@/domain/shared/Ids";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";

/** TK-39: acciones de plataforma del super admin (UC-53/56/57). */
async function sesionActual() {
  const usuario = await crearContenedor().sesion.actual();
  if (!usuario?.esSuperAdmin) redirect("/login");
  return usuario;
}

function empresaDe(formData: FormData): EmpresaId {
  const numero = Number(formData.get("empresaId"));
  if (!Number.isSafeInteger(numero) || numero <= 0) redirect("/plataforma?error=PLT-EMPRESA-NO-ENCONTRADA");
  return aEmpresaId(numero);
}

const texto = (formData: FormData, campo: string): string => String(formData.get(campo) ?? "").trim();

export async function cambiarActivaEmpresa(
  _estado: EstadoConfirmacion,
  formData: FormData,
): Promise<EstadoConfirmacion> {
  const usuario = await sesionActual();
  const activa = formData.get("activa") === "true";
  try {
    await crearContenedor().plataforma.cambiarActiva(usuario, empresaDe(formData), activa);
    return {};
  } catch (error) {
    if (error instanceof DomainError) return { error: "No se pudo actualizar la empresa." };
    throw error;
  }
}

export async function cancelarInvitacionPendiente(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData);
  const objetivo = String(formData.get("objetivo") ?? "");
  try {
    await crearContenedor().plataforma.cancelarInvitacion(usuario, empresaId, uuidDe<"Usuario">(objetivo));
  } catch (error) {
    if (error instanceof DomainError) redirect(`/plataforma?error=${error.codigo}`);
    throw error;
  }
  redirect("/plataforma");
}

const esquemaPrimerAdmin = z.object({
  email: z.email("Ingresá un correo válido."),
  nombres: z.string().trim().min(1, "Ingresá los nombres."),
  apellido: z.string().trim().min(1, "Ingresá el apellido."),
});

export async function invitarOtroPrimerAdmin(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const empresaId = empresaDe(formData);
  const datos = esquemaPrimerAdmin.safeParse({
    email: texto(formData, "email"),
    nombres: texto(formData, "nombres"),
    apellido: texto(formData, "apellido"),
  });
  if (!datos.success) redirect("/plataforma?error=PLT-DATOS-INVALIDOS");
  try {
    await crearContenedor().plataforma.invitarPrimerAdmin(usuario, empresaId, datos.data);
  } catch (error) {
    if (error instanceof DomainError) redirect(`/plataforma?error=${error.codigo}`);
    throw error;
  }
  redirect("/plataforma");
}

export async function crearEmpresa(formData: FormData): Promise<void> {
  const usuario = await sesionActual();
  const datos = esquemaPrimerAdmin.safeParse({
    email: texto(formData, "email"),
    nombres: texto(formData, "nombres"),
    apellido: texto(formData, "apellido"),
  });
  const nombre = texto(formData, "nombre");
  if (!datos.success || !nombre) redirect("/plataforma/empresas/nueva?error=PLT-DATOS-INVALIDOS");
  try {
    await crearContenedor().plataforma.crearEmpresa(usuario, {
      nombre,
      razonSocial: texto(formData, "razonSocial") || null,
      cuit: texto(formData, "cuit") || null,
      nombreFantasia: texto(formData, "nombreFantasia") || null,
      ...datos.data,
    });
  } catch (error) {
    if (error instanceof DomainError) redirect(`/plataforma/empresas/nueva?error=${error.codigo}`);
    throw error;
  }
  redirect("/plataforma");
}
