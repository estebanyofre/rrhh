import { Building2, ChevronDown, ChevronRight, LogOut, ShieldCheck } from "lucide-react";
import { cerrarSesion } from "@/app/(app)/acciones";
import { cn } from "cn";
import { MenuMovil } from "./MenuMovil";
import { Migas } from "./Migas";
import type { GrupoNavegacion } from "./navegacion";
import type { UsuarioDeNavegacion } from "./NavLateral";
import { estiloPerfil, etiquetaPerfil, iniciales } from "./perfil";

interface Props {
  readonly usuario: UsuarioDeNavegacion;
  readonly grupos: readonly GrupoNavegacion[];
  /** Nombre de la empresa activa; con más de una membresía es el botón de cambio (TK-39). */
  readonly empresa?: string | null;
  readonly puedeCambiarEmpresa?: boolean;
}

/**
 * Encabezado de 64 px con la empresa y las migas a la izquierda y el menú del
 * usuario a la derecha (docs/05-diseno-de-interfaz.md, 5.1). La búsqueda y la
 * acción rápida se agregan cuando existan sus pantallas.
 */
export function Encabezado({ usuario, grupos, empresa, puedeCambiarEmpresa = false }: Props) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-6">
      <MenuMovil usuario={usuario} grupos={grupos} />

      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {empresa && puedeCambiarEmpresa && (
          <>
            <a
              href="/empresas"
              aria-label="Cambiar de empresa"
              title="Cambiar de empresa"
              className="hidden min-h-11 min-w-0 max-w-[16rem] items-center gap-1.5 truncate rounded-[10px] px-2 text-sm font-medium text-text-2 transition-colors hover:bg-surface-2 lg:flex"
            >
              <Building2 size={16} aria-hidden="true" className="shrink-0 text-purple" />
              <span className="truncate">{empresa}</span>
              <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-text-3" />
            </a>
            <ChevronRight size={14} aria-hidden="true" className="hidden shrink-0 text-text-disabled lg:block" />
          </>
        )}
        {empresa && !puedeCambiarEmpresa && (
          <>
            <span title={empresa} className="hidden min-w-0 max-w-[16rem] truncate text-sm text-text-3 lg:block">
              {empresa}
            </span>
            <ChevronRight size={14} aria-hidden="true" className="hidden shrink-0 text-text-disabled lg:block" />
          </>
        )}
        <Migas grupos={grupos} />
      </div>

      <details className="group relative shrink-0">
        <summary
          className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-[10px] px-1.5 transition-colors hover:bg-surface-2 sm:px-2 [&::-webkit-details-marker]:hidden"
        >
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              estiloPerfil(usuario.perfil),
            )}
            aria-hidden="true"
          >
            {iniciales(usuario.nombre)}
          </span>
          <span className="sr-only max-w-[12rem] truncate text-sm font-medium text-text sm:not-sr-only">
            {usuario.nombre}
          </span>
          <ChevronDown
            size={16}
            aria-hidden="true"
            className="hidden text-text-3 transition-transform duration-150 group-open:rotate-180 sm:block"
          />
        </summary>

        <div className="absolute right-0 top-full mt-1 w-64 overflow-hidden rounded-[12px] border border-border bg-surface shadow-dialog">
          <div className="border-b border-border px-4 py-3">
            <p className="truncate text-sm font-medium text-text">{usuario.nombre}</p>
            <p className="truncate text-xs text-text-3">{usuario.email}</p>
            <span
              className={cn(
                "mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
                estiloPerfil(usuario.perfil),
              )}
            >
              {etiquetaPerfil(usuario.perfil)}
            </span>
          </div>
          <div className="p-1">
            <a
              href="/miperfil/seguridad"
              className="flex min-h-11 w-full items-center gap-2 rounded-[8px] px-3 text-left text-sm text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
            >
              <ShieldCheck size={16} aria-hidden="true" />
              Seguridad
            </a>
          </div>
          <form action={cerrarSesion} className="p-1">
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-2 rounded-[8px] px-3 text-left text-sm text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
            >
              <LogOut size={16} aria-hidden="true" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </details>
    </header>
  );
}
