import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/**
 * Pantalla de "no encontrado" (docs/05-diseno-de-interfaz.md, 6.13). Lleva de
 * vuelta al Inicio en lugar de dejar a la persona en un callejón sin salida.
 */
export function NoEncontrado() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-text-3">
        <FileQuestion size={26} aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold text-text">No encontrado</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-text-2">
        La página que buscás no existe o cambió de lugar. Revisá la dirección o volvé al inicio.
      </p>
      <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-6" })}>
        Volver al inicio
      </Link>
    </main>
  );
}
