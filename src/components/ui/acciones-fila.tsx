import Link from "next/link";
import type { ReactNode } from "react";
import { Eye, Pencil } from "lucide-react";
import { buttonVariants } from "./button";

/**
 * Acciones de una fila o tarjeta (docs/05-diseno-de-interfaz.md, 5.3).
 * La acción de edición o detalle siempre es un enlace a una pantalla propia;
 * las acciones destructivas se pasan como hijo y abren su confirmación.
 */
export function AccionesFila({ editarHref, etiquetaEditar = "Editar", textoEditar = "Editar", iconoEditar = "editar", children }: {
  readonly editarHref?: string;
  readonly etiquetaEditar?: string;
  readonly textoEditar?: string;
  readonly iconoEditar?: "editar" | "ver";
  readonly children?: ReactNode;
}) {
  const Icono = iconoEditar === "ver" ? Eye : Pencil;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {editarHref && (
        <Link href={editarHref} aria-label={etiquetaEditar}
          className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-9 gap-1.5" })}>
          <Icono size={16} aria-hidden="true" />
          {textoEditar}
        </Link>
      )}
      {children}
    </div>
  );
}
