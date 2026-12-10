import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { crearContenedor } from "@/lib/container";

// Toda la aplicación es privada: el esqueleto depende del usuario de la petición.
export const dynamic = "force-dynamic";

/**
 * Carga una vez por petición el usuario, su perfil, sus permisos y su alcance
 * (react `cache` comparte el resultado con las páginas). Si no hay contexto,
 * manda al acceso; un usuario de Auth sin fila activa ve el aviso de inactivo.
 */
export default async function AppLayout({ children }: { readonly children: ReactNode }) {
  const { sesion, organizacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) {
    const identidad = await sesion.verificar();
    redirect(identidad ? "/login?motivo=inactivo" : "/login");
  }
  // El encabezado muestra con qué empresa se trabaja; falta si todavía no se configuró.
  const empresa = await organizacion.nombreEmpresa(usuario);

  return <AppShell usuario={usuario} empresa={empresa}>{children}</AppShell>;
}
