"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

export function FiltrosDesplegables({ children, activos }: { children: ReactNode; activos: number | boolean }) {
  const detalle = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const ancho = window.matchMedia("(min-width: 768px)");
    const adaptar = () => {
      if (detalle.current) detalle.current.open = ancho.matches;
    };
    adaptar();
    ancho.addEventListener("change", adaptar);
    return () => ancho.removeEventListener("change", adaptar);
  }, []);

  return (
    <details ref={detalle} open className="group rounded-lg border border-border bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 font-medium md:hidden [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal size={16} aria-hidden="true" /> Filtros
        {activos ? <span className="text-sm text-text-2">{typeof activos === "number" ? `(${activos})` : "(activos)"}</span> : null}
      </summary>
      {children}
    </details>
  );
}
