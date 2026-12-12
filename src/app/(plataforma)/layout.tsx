import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Building2, LayoutDashboard, LogOut, ShieldCheck, Users } from "lucide-react";
import { crearContenedor } from "@/lib/container";
import { cerrarSesion } from "@/app/(app)/acciones";

// TK-39: la plataforma del super admin vive fuera de la aplicacion de empresa.
export const dynamic = "force-dynamic";

export default async function PlataformaLayout({ children }: { readonly children: ReactNode }) {
  const { sesion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) {
    const identidad = await sesion.verificar();
    redirect(identidad ? "/login?motivo=inactivo" : "/login");
  }
  // TK-56 (RN-AUT-22): el super admin también verifica su doble factor.
  if (!usuario.sesionVerificada) redirect("/login/verificar");
  if (!usuario.esSuperAdmin) redirect("/");

  return (
    <div className="flex min-h-svh bg-bg">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-surface p-4 sm:flex">
        <p className="flex items-center gap-2 px-2 text-sm font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-lavender text-purple" aria-hidden="true">
            <Users size={18} />
          </span>
          RRHH · Plataforma
        </p>
        <nav aria-label="Plataforma" className="mt-6 space-y-1 text-sm">
          <a href="/plataforma" className="flex min-h-11 items-center gap-2 rounded-lg bg-lavender px-3 font-medium text-purple">
            <LayoutDashboard size={18} aria-hidden="true" />
            Resumen
          </a>
          <a href="/plataforma/empresas/nueva" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-text-2 transition-colors hover:bg-surface-2">
            <Building2 size={18} aria-hidden="true" />
            Nueva empresa
          </a>
          <a href="/plataforma/usuarios" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-text-2 transition-colors hover:bg-surface-2">
            <Users size={18} aria-hidden="true" />
            Usuarios
          </a>
          <a href="/plataforma/seguridad" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-text-2 transition-colors hover:bg-surface-2">
            <ShieldCheck size={18} aria-hidden="true" />
            Seguridad
          </a>
        </nav>
        <div className="mt-auto border-t border-border pt-4">
          <p className="px-2 text-sm font-medium">{usuario.nombre}</p>
          <p className="px-2 text-xs text-text-3">Super admin</p>
          <form action={cerrarSesion} className="mt-2">
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm text-text-2 transition-colors hover:bg-surface-2"
            >
              <LogOut size={16} aria-hidden="true" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
