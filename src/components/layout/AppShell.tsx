import type { ReactNode } from "react";
import { cookies } from "next/headers";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { Encabezado } from "./Encabezado";
import { NavLateral, type UsuarioDeNavegacion } from "./NavLateral";
import { cookieNavegacion, navegacionVisible } from "./navegacion";

/**
 * Esqueleto de la aplicación autenticada: barra lateral, encabezado y
 * contenido. Recibe el contexto ya verificado por el layout.
 */
export async function AppShell({
  usuario,
  empresa,
  puedeCambiarEmpresa = false,
  children,
}: {
  readonly usuario: ContextoUsuario;
  readonly empresa?: string | null;
  /** TK-39: con más de una membresía activa, el encabezado ofrece cambiar. */
  readonly puedeCambiarEmpresa?: boolean;
  readonly children: ReactNode;
}) {
  const grupos = navegacionVisible(usuario.permisos, usuario.perfil, usuario.empleadoId !== null);
  const datos: UsuarioDeNavegacion = {
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email,
    perfil: usuario.perfil,
  };
  const colapsadaInicial = (await cookies()).get(cookieNavegacion(usuario.id))?.value === "1";

  return (
    <div className="flex min-h-svh bg-canvas">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[10px] focus:bg-dark focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-on-dark"
      >
        Saltar al contenido
      </a>

      <NavLateral usuario={datos} grupos={grupos} colapsadaInicial={colapsadaInicial} />

      <div className="flex min-h-svh min-w-0 flex-1 flex-col">
        <Encabezado usuario={datos} grupos={grupos} empresa={empresa} puedeCambiarEmpresa={puedeCambiarEmpresa} />
        <main
          id="contenido"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
