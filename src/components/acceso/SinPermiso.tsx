import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/**
 * Pantalla de "sin permiso" (docs/05-diseno-de-interfaz.md, 6.13). Explica a
 * quién pedir acceso en lugar de mostrar un error genérico.
 */
export function SinPermiso() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-lavender text-purple">
        <LockKeyhole size={26} aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold text-text">Sin permiso</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-text-2">
        Tu perfil no tiene acceso a esta sección. Si la necesitás para tu trabajo, pedile a quien
        administra los usuarios que te habilite el permiso.
      </p>
      <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-6" })}>
        Volver al inicio
      </Link>
    </main>
  );
}
