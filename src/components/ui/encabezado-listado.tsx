import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { buttonVariants } from "./button";

/**
 * Cabecera común de las pantallas de listado (docs/05-diseno-de-interfaz.md, 5.3).
 * El título y el botón de alta comparten altura; el conteo va debajo del título.
 */
export function EncabezadoListado({ titulo, descripcion, accion }: {
  readonly titulo: string;
  readonly descripcion?: ReactNode;
  readonly accion?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h1 className="text-[28px] font-[650] leading-tight text-text">{titulo}</h1>
        {descripcion && <div className="text-sm text-text-2">{descripcion}</div>}
      </div>
      {accion && <div className="flex shrink-0 flex-wrap items-center gap-2">{accion}</div>}
    </header>
  );
}

/** Enlace primario de alta, alineado con el título de la pantalla. */
export function BotonNuevo({ href, children, etiqueta }: {
  readonly href: string;
  readonly children: ReactNode;
  readonly etiqueta?: string;
}) {
  return (
    <Link href={href} aria-label={etiqueta} className={buttonVariants({ className: "min-h-11 gap-2" })}>
      <Plus size={18} aria-hidden="true" />
      {children}
    </Link>
  );
}
