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
  // TK-56 (RN-AUT-22): con el doble factor activo y la sesión pendiente, lo
  // único accesible es completar la verificación o cerrar sesión.
  if (!usuario.sesionVerificada) redirect("/login/verificar");
  // TK-39: el super admin vive en /plataforma y quien no eligió empresa (o
  // no tiene ninguna activa) pasa por la página de elección. Nunca se
  // muestran dos empresas a la vez: este layout siempre tiene una sola.
  if (usuario.esSuperAdmin) redirect("/plataforma");
  if (usuario.empresaId === null) redirect("/empresas");

  const resumen = await organizacion.resumenEmpresa(usuario);
  return (
    <AppShell
      usuario={usuario}
      empresa={resumen.nombre}
      puedeCambiarEmpresa={resumen.membresiasActivas > 1}
    >
      {children}
    </AppShell>
  );
}
