"use server";

import { redirect } from "next/navigation";
import { crearContenedor } from "@/lib/container";

/** UC-01: cierra la sesión de Supabase y vuelve al acceso. */
export async function cerrarSesion(): Promise<void> {
  await crearContenedor().autenticacion.cerrarSesion();
  redirect("/login");
}
