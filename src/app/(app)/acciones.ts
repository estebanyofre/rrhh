"use server";

import { redirect } from "next/navigation";
import { crearContenedor } from "@/lib/container";
import { borrarEmpresaActiva } from "@/lib/empresaActiva";

/** UC-01: cierra la sesión de Supabase, limpia la empresa activa y vuelve al acceso. */
export async function cerrarSesion(): Promise<void> {
  await crearContenedor().autenticacion.cerrarSesion();
  await borrarEmpresaActiva();
  redirect("/login");
}
