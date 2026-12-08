import Link from "next/link";
import { LogIn } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/**
 * Se muestra cuando la petición no trae una sesión válida. En T1.1 la ruta
 * protegida redirige a `/login`; mientras tanto, este estado evita renderizar
 * datos sin usuario.
 */
export function SesionRequerida() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-sky-blue text-blue">
        <LogIn size={26} aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold text-text">Necesitás iniciar sesión</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-text-2">
        Tu sesión no está activa o venció. Volvé a entrar para ver esta sección.
      </p>
      <Link href="/login" className={buttonVariants({ className: "mt-6" })}>
        Ir al acceso
      </Link>
    </main>
  );
}
