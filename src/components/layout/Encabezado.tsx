import { ChevronDown, LogOut } from "lucide-react";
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
}

/**
 * Encabezado de 64 px con migas a la izquierda y el menú del usuario a la
 * derecha (docs/05-diseno-de-interfaz.md, 5.1). La búsqueda y la acción rápida
 * se agregan cuando existan sus pantallas.
 */
export function Encabezado({ usuario, grupos }: Props) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-6">
      <MenuMovil usuario={usuario} grupos={grupos} />

      <div className="min-w-0 flex-1">
        <Migas grupos={grupos} />
      </div>

      <details className="group relative shrink-0">
        <summary
          aria-label={`Menú de ${usuario.nombre}`}
          className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-[10px] px-1.5 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-2 [&::-webkit-details-marker]:hidden"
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
          <span className="hidden max-w-[12rem] truncate text-sm font-medium text-text sm:block">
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
              className="flex h-10 w-full items-center gap-2 rounded-[8px] px-3 text-left text-sm text-text-2 transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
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
