import { ChevronDown, ChevronRight, LogOut } from "lucide-react";
import { cerrarSesion } from "@/app/(app)/acciones";
import { cn } from "cn";
import { MenuMovil } from "./MenuMovil";
import { Migas } from "./Migas";
import type { GrupoNavegacion } from "./navegacion";
import type { UsuarioDeNavegacion } from "./NavLateral";
import { ESTILO_PERFIL, ETIQUETA_PERFIL, iniciales } from "./perfil";

interface Props {
  readonly usuario: UsuarioDeNavegacion;
  readonly grupos: readonly GrupoNavegacion[];
  /** Nombre de la única empresa; falta cuando todavía no se configuró (UC-40). */
  readonly empresa?: string | null;
}

/**
 * Encabezado de 64 px con la empresa y las migas a la izquierda y el menú del
 * usuario a la derecha (docs/05-diseno-de-interfaz.md, 5.1). La búsqueda y la
 * acción rápida se agregan cuando existan sus pantallas.
 */
export function Encabezado({ usuario, grupos, empresa }: Props) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-6">
      <MenuMovil usuario={usuario} grupos={grupos} />

      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {empresa && (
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
              ESTILO_PERFIL[usuario.perfil],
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
                ESTILO_PERFIL[usuario.perfil],
              )}
            >
              {ETIQUETA_PERFIL[usuario.perfil]}
            </span>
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
