"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { IconoDeNavegacion } from "./IconoNavegacion";
import type { GrupoNavegacion } from "./navegacion";

interface Props {
  readonly grupos: readonly GrupoNavegacion[];
  /** Barra angosta: oculta los textos y centra los íconos. */
  readonly compacta?: boolean;
  readonly alNavegar?: () => void;
}

function estaActiva(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function ListaNavegacion({ grupos, compacta = false, alNavegar }: Props) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegación principal" className="space-y-6">
      {grupos.map((grupo, indice) => (
        <div key={grupo.titulo ?? `grupo-${indice}`}>
          {grupo.titulo && (
            <p
              className={cn(
                "mb-2 px-3 text-[11px] font-medium uppercase tracking-wide text-text-3",
                compacta ? "hidden" : "md:hidden lg:block",
              )}
            >
              {grupo.titulo}
            </p>
          )}
          <ul className="space-y-1">
            {grupo.entradas.map((entrada) => {
              const activa = estaActiva(pathname, entrada.href);
              return (
                <li key={entrada.href}>
                  <Link
                    href={entrada.href}
                    onClick={alNavegar}
                    aria-current={activa ? "page" : undefined}
                    title={compacta ? entrada.etiqueta : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors duration-150",
                      "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      activa
                        ? "bg-lavender text-purple"
                        : "text-text-2 hover:bg-surface-2 hover:text-text",
                      compacta ? "justify-center" : "md:justify-center lg:justify-start",
                    )}
                  >
                    <IconoDeNavegacion icono={entrada.icono} />
                    <span className={compacta ? "sr-only" : "md:sr-only lg:not-sr-only"}>
                      {entrada.etiqueta}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
