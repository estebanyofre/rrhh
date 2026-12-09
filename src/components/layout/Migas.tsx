"use client";

import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import type { GrupoNavegacion } from "./navegacion";

/**
 * Migas de pan del encabezado. Se arman del mismo menú que ve la persona, así
 * que nunca muestran una sección que no le corresponde.
 */
export function Migas({ grupos }: { readonly grupos: readonly GrupoNavegacion[] }) {
  const pathname = usePathname();

  for (const grupo of grupos) {
    for (const entrada of grupo.entradas) {
      const activa =
        entrada.href === "/"
          ? pathname === "/"
          : pathname === entrada.href || pathname.startsWith(`${entrada.href}/`);
      if (!activa) continue;

      return (
        <nav aria-label="Ubicación" className="min-w-0">
          <ol className="flex items-center gap-1.5 text-sm">
            {grupo.titulo && grupo.titulo !== entrada.etiqueta && (
              <>
                <li className="hidden shrink-0 text-text-3 sm:block">{grupo.titulo}</li>
                <li aria-hidden="true" className="hidden text-text-disabled sm:block">
                  <ChevronRight size={14} />
                </li>
              </>
            )}
            <li aria-current="page" className="truncate font-medium text-text">
              {entrada.etiqueta}
            </li>
          </ol>
        </nav>
      );
    }
  }

  return <span className="text-sm font-medium text-text">RRHH</span>;
}
