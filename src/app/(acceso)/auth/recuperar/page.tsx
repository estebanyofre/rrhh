import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioRecuperacion } from "@/components/acceso/FormularioRecuperacion";
import { crearContenedor } from "@/lib/container";
import { solicitarRecuperacion } from "./acciones";

export const metadata = {
  title: "Recuperar contraseña",
  referrer: "no-referrer",
};

// Depende de la sesión: nunca se prerenderiza.
export const dynamic = "force-dynamic";

export default async function RecuperarPage() {
  const usuario = await crearContenedor().sesion.actual();
  if (usuario) {
    if (usuario.esSuperAdmin) redirect("/plataforma");
    if (usuario.empresaId === null) redirect("/empresas");
    redirect("/");
  }

  return (
    <main className="grid min-h-svh place-items-center px-6 py-12">
      <section className="w-full max-w-sm space-y-5 rounded-lg border bg-surface p-6 shadow-card">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">¿Olvidaste tu contraseña?</h1>
          <p className="text-sm leading-relaxed text-text-2">
            Ingresá el correo de tu cuenta y te enviamos un enlace para crear una contraseña nueva.
          </p>
        </div>
        <FormularioRecuperacion accion={solicitarRecuperacion} />
        <Link href="/login" className="text-sm text-purple underline">Volver al acceso</Link>
      </section>
    </main>
  );
}
