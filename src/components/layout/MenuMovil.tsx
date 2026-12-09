"use client";

import { useEffect, useRef } from "react";
import { Menu, Users, X } from "lucide-react";
import { cn } from "cn";
import { ListaNavegacion } from "./ListaNavegacion";
import type { GrupoNavegacion } from "./navegacion";
import type { UsuarioDeNavegacion } from "./NavLateral";
import { ESTILO_PERFIL, ETIQUETA_PERFIL, iniciales } from "./perfil";
import { usePathname } from "next/navigation";

interface Props {
  readonly usuario: UsuarioDeNavegacion;
  readonly grupos: readonly GrupoNavegacion[];
}

/**
 * Cajón de navegación para móvil. Usa `<dialog>` nativo: atrapa el foco, se
 * cierra con Escape y deja el fondo inerte sin código extra (sección 8).
 */
export function MenuMovil({ usuario, grupos }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    dialogo.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogo.current?.showModal()}
        aria-label="Abrir menú"
        className="flex size-10 shrink-0 items-center justify-center rounded-[10px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
      >
        <Menu size={20} aria-hidden="true" />
      </button>

      <dialog
        ref={dialogo}
        aria-label="Menú principal"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-0 h-dvh max-h-none w-[86vw] max-w-xs rounded-none border-0 bg-surface p-0 text-text shadow-dialog backdrop:bg-dark/30 md:hidden"
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <span className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-lavender text-purple">
              <Users size={20} aria-hidden="true" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">RRHH</span>
          </span>
          <button
            type="button"
            onClick={() => dialogo.current?.close()}
            aria-label="Cerrar menú"
            className="flex size-10 items-center justify-center rounded-[10px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="flex h-[calc(100dvh-4rem)] flex-col">
          <div className="flex-1 overflow-y-auto p-3">
            <ListaNavegacion grupos={grupos} alNavegar={() => dialogo.current?.close()} />
          </div>
          <div className="flex shrink-0 items-center gap-3 border-t border-border p-4">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                ESTILO_PERFIL[usuario.perfil],
              )}
              aria-hidden="true"
            >
              {iniciales(usuario.nombre)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-text">{usuario.nombre}</p>
              <p className="truncate text-xs text-text-3">{ETIQUETA_PERFIL[usuario.perfil]}</p>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
