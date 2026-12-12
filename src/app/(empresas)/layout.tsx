import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { LogOut, Users } from "lucide-react";
import { crearContenedor } from "@/lib/container";
import { cerrarSesion } from "@/app/(app)/acciones";

// TK-39: la eleccion de empresa vive fuera del layout de empresa, porque
// todavia no hay una empresa activa (o se viene a cambiarla).
export const dynamic = "force-dynamic";

export default async function EmpresasLayout({ children }: { readonly children: ReactNode }) {
  const { sesion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) {
    const identidad = await sesion.verificar();
    redirect(identidad ? "/login?motivo=inactivo" : "/login");
  }
  // TK-56 (RN-AUT-22): antes de elegir empresa, la sesión debe verificar.
  if (!usuario.sesionVerificada) redirect("/login/verificar");
  if (usuario.esSuperAdmin) redirect("/plataforma");

  return (
    <div className="flex min-h-svh flex-col bg-bg">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-lavender text-purple" aria-hidden="true">
            <Users size={18} />
          </span>
          RRHH
        </p>
        <div className="flex items-center gap-3">
          <p className="hidden text-right text-sm sm:block">
            <span className="block font-medium">{usuario.nombre}</span>
            <span className="block text-text-3">{usuario.email}</span>
          </p>
          <form action={cerrarSesion}>
            <button
              type="submit"
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-text-2 transition-colors hover:bg-surface-2"
            >
              <LogOut size={16} aria-hidden="true" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}
