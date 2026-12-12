"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Users } from "lucide-react";
import type { CodigoPerfil } from "@/application/shared/ContextoUsuario";
import { cn } from "cn";
import { ListaNavegacion } from "./ListaNavegacion";
import { cookieNavegacion, type GrupoNavegacion } from "./navegacion";
import { estiloPerfil, etiquetaPerfil, iniciales } from "./perfil";

export interface UsuarioDeNavegacion {
  readonly id: string;
  readonly nombre: string;
  readonly email: string;
  readonly perfil: CodigoPerfil | null;
}

interface Props {
  readonly usuario: UsuarioDeNavegacion;
  readonly grupos: readonly GrupoNavegacion[];
  /** Leído de la cookie en el servidor para no parpadear al hidratar. */
  readonly colapsadaInicial: boolean;
}

/**
 * Barra lateral de escritorio y tableta. En tableta se muestra angosta; en
 * escritorio se puede contraer y el estado se recuerda por usuario, como pide
 * docs/05-diseno-de-interfaz.md, sección 5.1. En móvil la reemplaza el cajón.
 */
export function NavLateral({ usuario, grupos, colapsadaInicial }: Props) {
  const [colapsada, setColapsada] = useState(colapsadaInicial);
  const clave = cookieNavegacion(usuario.id);

  function alternar() {
    const siguiente = !colapsada;
    setColapsada(siguiente);
    const seguro = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${clave}=${siguiente ? "1" : "0"}; path=/; max-age=31536000; samesite=lax${seguro}`;
  }

  return (
    <aside
      aria-label="Barra lateral"
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col border-r border-border bg-surface md:flex",
        colapsada ? "w-[72px]" : "w-[72px] lg:w-64",
      )}
    >
      <div className={cn("flex h-16 shrink-0 items-center border-b border-border", colapsada ? "justify-center px-2" : "justify-center px-2 lg:justify-start lg:px-4")}>
        <Link
          href="/"
          aria-label="RRHH, ir al inicio"
          className="flex items-center gap-2.5 rounded-[10px] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-lavender text-purple">
            <Users size={20} aria-hidden="true" />
          </span>
          <span className={cn("text-[15px] font-semibold tracking-tight text-text", colapsada ? "hidden" : "hidden lg:inline")}>
            RRHH
          </span>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-4">
        <ListaNavegacion grupos={grupos} compacta={colapsada} />
      </div>

      <div className="shrink-0 border-t border-border p-3">
        <div className={cn("flex items-center gap-3 rounded-[10px] px-2 py-2", colapsada ? "justify-center" : "justify-center lg:justify-start")}>
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              estiloPerfil(usuario.perfil),
            )}
            aria-hidden="true"
          >
            {iniciales(usuario.nombre)}
          </span>
          <div className={cn("min-w-0", colapsada ? "hidden" : "hidden lg:block")}>
            <p className="truncate text-[13px] font-medium text-text">{usuario.nombre}</p>
            <p className="truncate text-xs text-text-3">{etiquetaPerfil(usuario.perfil)}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={alternar}
          aria-label={colapsada ? "Expandir menú" : "Contraer menú"}
          aria-expanded={!colapsada}
          className={cn(
            "mt-2 hidden h-9 w-full items-center gap-2 rounded-[10px] px-3 text-sm text-text-2 transition-colors hover:bg-surface-2 hover:text-text lg:flex",
            "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            colapsada && "justify-center",
          )}
        >
          {colapsada ? (
            <ChevronRight size={16} aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Contraer</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
